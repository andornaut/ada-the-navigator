import type { Rect } from "@andornaut/game-kit/runtime/rect";
import type { ButtonSize } from "@andornaut/game-kit/runtime/ui/buttonLayout";
import { setButtonRole } from "@andornaut/game-kit/runtime/web/ui/dom/buttonLayout";
import { focusTarget } from "@andornaut/game-kit/runtime/web/ui/dom/focusModality";
import { mountLayout } from "@andornaut/game-kit/runtime/web/ui/dom/layoutTree";

import {
  CAST,
  castFrames,
  type CastKey,
  castPortrait,
  type CastPortraitSheet,
  STORY_CAST,
} from "../../data/cast.ts";
import { ARCHIE_NAMED, type Speaker, SPEAKERS } from "../../data/conversations.ts";
import { SCREEN } from "../../data/screen.ts";
import type { Background } from "../../data/storybook.ts";
import { showsStoryNext, type StoryChoice, type StoryPage } from "../../model/index.ts";
import {
  createActionFooter,
  createFooterFace,
  type FooterAction,
  type FooterArrangement,
} from "../actionFooter.ts";
import {
  assertAdaActionBindings,
  assertAdaActionMetadata,
  bindAdaAction,
  resolveAdaForegroundAction,
} from "../actions/index.ts";
import { showDialogueChoiceStatus } from "../dialogueChoice.ts";
import {
  type StoryPanelContainer,
  type StoryPanelNative,
  type StoryPanelSchema,
  storyPanelTree,
} from "../dialoguePanelTree.ts";
import {
  AWAITING_TAB,
  COMPACT_PORTRAITS,
  FAMILY_PORTRAITS,
  familyPortrait,
  portraitBackground,
  portraitFrame,
  selectPortraitCrop,
  SPEAKING_FRAME_MS,
  storySpeakerName,
  TAB_COLOURS,
} from "../dialoguePortraits.ts";
import { registerForegroundSurface } from "../foregroundInput.ts";
import { PRESS_CUE } from "../layout/core/index.ts";
import {
  COLOURS,
  CONVERSATION_BOX,
  font,
  fromHudEdge,
  safeEdge,
  SCROLL,
  slice,
  SMALL_BUTTON_GAP,
  SPACING,
  STORY_BACKGROUND,
  STORY_CHOICE_GAP,
  STORY_PANEL,
  STORY_PANEL_TOP,
  STORY_ROOM_PANEL_TOP,
  STORY_SKIP,
  STORY_TOPIC_PREVIOUS_MIN,
  STORY_TOPIC_PREVIOUS_SHARE,
  storyCamera,
  TYPE,
  units,
  VIEW_PROPERTIES,
} from "../layout/index.ts";
import {
  BUTTON_SLICE,
  frameBoxIn,
  frameSize,
  readViewUnit,
  VIEW_SCALE_EVENT,
} from "../layoutDom/index.ts";
import { FOCUS_STYLE, TEXT_TOKENS } from "../modal.ts";
import { createStandardTextAction } from "../standardTextAction.ts";
import { type TitleScreenArt, titleShipView } from "../start/index.ts";
import { bedroomBackground, isBedroom } from "./bedroom.ts";
import {
  breathKeyframes,
  loadStoryArt,
  overnightSeconds,
  type OvernightStep,
  overnightSteps,
  type StoryArt,
  storyBackgroundKey,
  type StoryOverlay,
  type TransitionStep,
  transitionStepsForBackgrounds,
} from "./storyArt.ts";
import { createStoryOverlay } from "./storySceneView.ts";

export interface StoryLabels {
  readonly next: string;
  readonly previous: string;
  readonly skip: string;
}

export interface StoryPageView {
  readonly background: Background;
  /**
   * An aboard page's title ship, in the selected paint with its page's jets, drawn on the aboard
   * canvas over the galaxy's live field, which the scene draws.
   */
  readonly aboard?: { readonly art: TitleScreenArt; readonly paint: string | null };
  /** The chapter's panel title, heading the text on opening, resolution and closing pages. */
  readonly heading?: string;
  readonly speaker?: string;
  readonly text: string;
  readonly choices?: readonly Pick<StoryChoice, "completed" | "label">[];
  /** Whether Next (or its named action) shows: every page but a choice page. */
  readonly next: boolean;
  readonly topicList?: true;
  readonly action?: string;
  readonly canGoBack: boolean;
  readonly previousAction?: string;
  /**
   * Whether Skip shows: only where it passes a page Next or the named action would show, so
   * not on the story run's end, the page before it or the sleep scene.
   */
  readonly canSkip: boolean;
  /** Ada's room page, where the pause button shows, so the panel's top cap sits lower. */
  readonly room?: boolean;
  /**
   * The overnight sleep scene: no panel or Skip, and a tap anywhere moves on. Art's overnight
   * sequence plays over it, or its reduced-motion steps when motion is reduced.
   */
  readonly sleep?: boolean;
  /** The holodisk's insertion aboard, where Art's holodisk moment plays over the background. */
  readonly holodisk?: boolean;
  /** The story run the page belongs to: its pages anchor each background for the whole run. */
  readonly run?: { readonly id: string; readonly pages: readonly StoryPage[] };
}

/** A model page as the storybook shows it, with the choices on show. */
export function storyPageView(
  page: StoryPage,
  choices: readonly StoryChoice[],
  canGoBack: boolean,
  canSkip: boolean,
): StoryPageView {
  return {
    background: page.background,
    canGoBack,
    canSkip: canSkip && showsStoryNext(page) && choices.length === 0,
    ...(page.heading ? { heading: page.heading } : {}),
    text: page.text,
    ...(page.speaker ? { speaker: page.speaker } : {}),
    ...(choices.length
      ? {
          choices: choices.map(({ completed, label }) => ({
            ...(completed ? { completed } : {}),
            label,
          })),
        }
      : {}),
    ...(page.action ? { action: page.action } : {}),
    ...(page.previousAction ? { previousAction: page.previousAction } : {}),
    ...(page.id === "room" ? { room: true } : {}),
    ...(page.sleep ? { sleep: true } : {}),
    ...(page.holodisk ? { holodisk: true } : {}),
    next: page.showActionWithChoices === true || (!page.choices && choices.length === 0),
    ...(page.questions?.length && page.showActionWithChoices ? { topicList: true } : {}),
  };
}

/** A run page at its tallest: every choice or question it offers, as on its first showing. */
function tallestView(page: StoryPage): StoryPageView {
  return storyPageView(page, page.choices ?? page.questions ?? [], true, true);
}

// The breath's alpha curve as linear keyframes, fine enough to follow the cosine.
const BREATH_SAMPLES = 24;

// The speakers with a portrait sheet: the conversation box's own and the cast's.
export type StoryPortraitId =
  keyof typeof COMPACT_PORTRAITS | keyof typeof FAMILY_PORTRAITS | CastKey;

// The cast keys whose story pages speak (data/cast.ts STORY_CAST).
const STORY_CAST_KEYS = Object.keys(CAST) as CastKey[];

// Each speaker's 32 portrait sheet for the storybook panel (art/conversation.md "Sizes"): the same
// frames as the compact sheet, drawn at 2x in the 68 frame.
export const STORY_PORTRAITS: Readonly<Partial<Record<StoryPortraitId, CastPortraitSheet>>> = {
  ada: { frames: 2, url: "/art/portraits/ada.png" },
  archie: { frames: 10, url: "/art/portraits/archie.png" },
  astra: { frames: 5, url: "/art/portraits/astra.png" },
  penny: { frames: 3, url: "/art/portraits/penny.png" },
  ...FAMILY_PORTRAITS,
  ...Object.fromEntries(STORY_CAST_KEYS.map((key) => [key, castPortrait(key, false)])),
};

/** A story page speaker with a portrait, on its side, with whether Archie is named. */
export interface StoryPortrait {
  readonly named: boolean;
  readonly side: "left" | "right";
  readonly speaker: StoryPortraitId;
}

/** The portrait for a page's speaker name; null for narration or a speaker Art has not drawn. */
export function storyPortrait(name: string | undefined): StoryPortrait | null {
  const family = familyPortrait(name);
  if (family) {
    return { named: false, side: "right", speaker: family };
  }
  if (name === ARCHIE_NAMED.name) {
    return { named: true, side: SPEAKERS.archie.side, speaker: "archie" };
  }
  const cast =
    name === undefined
      ? undefined
      : (STORY_CAST[name] ??
        (Object.entries(CAST).find(([, member]) => member.name === name)?.[0] as
          CastKey | undefined));
  if (cast) {
    return { named: false, side: "right", speaker: cast };
  }
  const speaker = (Object.keys(COMPACT_PORTRAITS) as (keyof typeof COMPACT_PORTRAITS)[]).find(
    (id) => SPEAKERS[id].name === name,
  );
  return speaker ? { named: false, side: SPEAKERS[speaker].side, speaker } : null;
}

// The tab fills of speakers who appear only on story pages (art/controls.md).
export const STORY_TAB_COLOURS: Readonly<Record<string, string>> = {
  Dad: COLOURS.dadTab,
  Mom: COLOURS.momTab,
};

/** Decoded story images, held for the storybook's life, and each one's decode. */
export interface StoryImagePreload {
  readonly images: readonly HTMLImageElement[];
  /** Resolves once every listed image has decoded or failed to; an unlisted URL is ready. */
  ready(urls: readonly string[]): Promise<void>;
}

/**
 * Fetches and decodes each URL once and keeps the Image, so a frame swap, such as the holodisk's
 * four overlays, paints from a decoded image instead of decoding on first show.
 */
export function preloadStoryImages(
  urls: Iterable<string>,
  createImage: () => HTMLImageElement = () => new Image(),
): StoryImagePreload {
  const images: HTMLImageElement[] = [];
  const decoded = new Map<string, Promise<void>>();
  for (const url of new Set(urls)) {
    const image = createImage();
    image.src = url;
    images.push(image);
    decoded.set(
      url,
      image.decode().catch(() => undefined),
    );
  }
  return {
    images,
    ready: (wanted) => Promise.all(wanted.map((url) => decoded.get(url))).then(() => undefined),
  };
}

/** The speaker's name tab fill: their story, cast or conversation tab, or the neutral one. */
export function storyTabColour(name: string): string {
  const family = familyPortrait(name);
  const story = STORY_TAB_COLOURS[family ? FAMILY_PORTRAITS[family].address : name];
  if (story) {
    return story;
  }
  const cast =
    STORY_CAST[name] ??
    (Object.entries(CAST).find(([, member]) => member.name === name)?.[0] as CastKey | undefined);
  if (cast) {
    return CAST[cast].tab;
  }
  if (name === ARCHIE_NAMED.name) {
    return TAB_COLOURS.archieNamed ?? AWAITING_TAB;
  }
  const speaker = (Object.keys(SPEAKERS) as Speaker[]).find((id) => SPEAKERS[id].name === name);
  return (speaker && TAB_COLOURS[speaker]) ?? AWAITING_TAB;
}

/**
 * The sheet frame a page's portrait shows elapsed seconds after the page appears: a cast
 * member's one neutral frame, Ada's and Penny's neutral face, or Astra's or Archie's
 * speaking loop at 120 ms a frame, held on its first frame under reduced motion.
 */
export function storyPortraitFrame(
  reducedMotion: boolean,
  portrait: StoryPortrait,
  elapsed: number,
): number {
  const { speaker } = portrait;
  if (speaker === "mom" || speaker === "dad") {
    return FAMILY_PORTRAITS[speaker].neutral;
  }
  if (!Object.hasOwn(COMPACT_PORTRAITS, speaker)) {
    return castFrames(speaker as CastKey).neutral;
  }
  return portraitFrame(reducedMotion, {
    ...portrait,
    elapsed,
    mood: "neutral",
    speaker: speaker as keyof typeof COMPACT_PORTRAITS,
  });
}

const { image: PORTRAIT_IMAGE, inset: PORTRAIT_EDGE } = STORY_PANEL.portrait;

// Each sheet sized so one frame fills the 64 portrait; storyPortraitFrame picks the frame.
const STORY_PORTRAIT_RULES = Object.entries(STORY_PORTRAITS)
  .map(
    ([speaker, sheet]) => `
.ada-controls .ada-story-portrait[data-speaker="${speaker}"]{
  background:${portraitBackground(sheet, PORTRAIT_IMAGE)}
}`,
  )
  .join("");

export interface StoryOptions {
  readonly labels: StoryLabels;
  readonly onChoose: (index: number) => void;
  readonly onNext: () => void;
  readonly onPrevious: () => void;
  readonly onSkip: () => void;
  /** Whether a story transition plays as its reduced-motion steps. */
  readonly reducedMotion: () => boolean;
}

// The available rect: the page inset from each safe edge.
const AVAILABLE_WIDTH = `calc(100% - ${safeEdge("left", SPACING.pageInset)} - ${safeEdge(
  "right",
  SPACING.pageInset,
)})`;
// The panel grows from the available bottom up to its top cap, below the HUD row's lowest press
// area: Skip and Settings, or the pause button on Ada's room page.
const availableHeight = (top: number) =>
  `calc(100% - ${fromHudEdge("top", top)} - ${safeEdge("bottom", SPACING.pageInset)})`;

// The background canvas's width: display size, or the view's width or its height at the canvas's
// aspect, whichever is largest.
const ART_WIDTH = `max(${units(STORY_BACKGROUND.width)}, 100cqw, calc(100cqh * ${
  STORY_BACKGROUND.width
} / ${STORY_BACKGROUND.height}))`;

// The panel's padding, including the card's 2 frame.
const PANEL_PADDING = `calc(${units(STORY_PANEL.padding)} - ${slice(2)})`;
const HALF_GUTTER = `calc((100% - ${units(SCREEN.width)}) / 2)`;
const HALF_PANEL_LEFT = `max(${HALF_GUTTER}, ${safeEdge("left", 0)}, var(--ada-story-inset-left))`;
const HALF_PANEL_RIGHT = `max(${HALF_GUTTER}, ${safeEdge("right", 0)}, var(--ada-story-inset-right))`;
const HALF_PANEL_BOTTOM = `max(${safeEdge("bottom", 0)}, var(--ada-story-inset-bottom))`;
const HALF_TEXT_PADDING = `calc(${PANEL_PADDING} + var(${VIEW_PROPERTIES.areaLeft}) - ${HALF_GUTTER})`;
const halfPanelHeight = (top: number) =>
  `calc(100% - max(${fromHudEdge("top", top)}, var(--ada-story-inset-top)) - ${HALF_PANEL_BOTTOM})`;
const HALF_ACTION_RIGHT = "--ada-story-action-right";
const halfActionRight = (skipOffset: number) =>
  `max(${fromHudEdge("right", skipOffset)}, calc(${HALF_PANEL_RIGHT} + ${slice(2)} + ${HALF_TEXT_PADDING}))`;

const { choiceColumn, columnGap, rule } = STORY_PANEL;
// The choice column: its share of the inner width less the column gap, within its min and max.
const CHOICE_WIDTH = `clamp(${units(choiceColumn.min)}, calc((100% - ${units(columnGap)}) * ${
  choiceColumn.share
}), ${units(choiceColumn.max)})`;
const { tab } = CONVERSATION_BOX;

const PRESSED_STORY_BUTTON = `.ada-controls .ada-story
  .ui-standard-button.ada-button:not(:disabled,[aria-disabled=true]):is(${PRESS_CUE},[data-story-pressed])`;

export const STORYBOOK_STYLE = `
/* The title ship's frame box on the aboard canvas: its keyline, jets and hull fill it. */
.ada-controls .ada-story-ship{
  position:absolute;
  pointer-events:none
}
.ada-controls .ada-story-ship > *{
  position:absolute;
  inset:0;
  width:100%;
  height:100%;
  overflow:visible;
  image-rendering:pixelated
}

.ada-controls .ada-story-art-window{
  position:absolute;
  inset:0;
  overflow:hidden
}
.ada-controls .ada-story-half .ada-story-art-window{
  bottom:50%;
  overflow:visible
}
.ada-controls .ada-story-half .ada-story-background{
  height:200%;
  bottom:auto;
  overflow:visible
}
/* The bottom spread sits over the full backdrop, within the safe 720-unit game width.
   The controls share the copy's inset, with room for Settings when shown beside Skip. */
.ada-controls .ada-story-half{
  --ada-story-inset-top:env(safe-area-inset-top,0px);
  --ada-story-inset-right:env(safe-area-inset-right,0px);
  --ada-story-inset-bottom:env(safe-area-inset-bottom,0px);
  --ada-story-inset-left:env(safe-area-inset-left,0px);
  ${HALF_ACTION_RIGHT}:${halfActionRight(STORY_SKIP.right.besideSettings)}
}
:root[data-frame-turn="90"] .ada-controls .ada-story-half{
  --ada-story-inset-top:env(safe-area-inset-right,0px);
  --ada-story-inset-right:env(safe-area-inset-bottom,0px);
  --ada-story-inset-bottom:env(safe-area-inset-left,0px);
  --ada-story-inset-left:env(safe-area-inset-top,0px)
}
:root[data-frame-turn="-90"] .ada-controls .ada-story-half{
  --ada-story-inset-top:env(safe-area-inset-left,0px);
  --ada-story-inset-right:env(safe-area-inset-top,0px);
  --ada-story-inset-bottom:env(safe-area-inset-right,0px);
  --ada-story-inset-left:env(safe-area-inset-bottom,0px)
}
.ada-controls.ada-no-settings-button .ada-story-half{
  ${HALF_ACTION_RIGHT}:${halfActionRight(STORY_SKIP.right.corner)}
}
.ada-controls .ada-story.ada-story-half .ada-story-panel{
  left:${HALF_PANEL_LEFT};
  right:${HALF_PANEL_RIGHT};
  bottom:${HALF_PANEL_BOTTOM};
  transform:none;
  width:auto;
  padding-left:${HALF_TEXT_PADDING};
  padding-right:calc(var(${HALF_ACTION_RIGHT}) - ${HALF_PANEL_RIGHT} - ${slice(2)});
  min-height:min(50%, ${halfPanelHeight(STORY_PANEL_TOP)});
  max-height:${halfPanelHeight(STORY_PANEL_TOP)}
}
.ada-controls .ada-story.ada-story-half .ada-story-panel.ada-story-room{
  min-height:min(50%, ${halfPanelHeight(STORY_ROOM_PANEL_TOP)});
  max-height:${halfPanelHeight(STORY_ROOM_PANEL_TOP)}
}
.ada-controls .ada-story-background{
  position:absolute;
  inset:0;
  overflow:hidden;
  container-type:size;
  pointer-events:auto
}

/* Art's canvas at display size, scaled up only to cover a view past it, nearest neighbour. Its
   rect is the story camera's, set as each page shows; this default centres Art's default canvas
   across. The incoming frame fades over the base. */
.ada-controls .ada-story-art{
  position:absolute;
  left:calc(50% - ${ART_WIDTH} / 2);
  top:0;
  width:${ART_WIDTH};
  aspect-ratio:${STORY_BACKGROUND.width} / ${STORY_BACKGROUND.height};
  background:center / 100% 100% no-repeat;
  image-rendering:pixelated
}

/* A composite background's overlay, and the overnight sequence's, placed on the canvas by the
   manifest's at, nearest neighbour. */
.ada-controls .ada-story-overlay{
  position:absolute;
  background:0 0 / 100% 100% no-repeat;
  image-rendering:pixelated;
  pointer-events:none
}

/* The light spread: the text column and the choice column side by side, the panel only as tall as
   its page needs up to its top cap, its width and bottom edge fixed. */
.ada-controls .ada-story-panel{
  position:absolute;
  left:50%;
  bottom:${safeEdge("bottom", SPACING.pageInset)};
  transform:translateX(-50%);
  width:min(${AVAILABLE_WIDTH}, ${units(STORY_PANEL.maxWidth)});
  max-width:none;
  max-height:${availableHeight(STORY_PANEL_TOP)};
  padding:${PANEL_PADDING};
  flex-direction:row;
  align-items:stretch;
  gap:${units(columnGap)};
  pointer-events:auto
}
.ada-controls .ada-story .ada-story-panel{
  width:min(${AVAILABLE_WIDTH}, ${units(SCREEN.width)})
}
.ada-controls .ada-story-panel.ada-story-room{
  max-height:${availableHeight(STORY_ROOM_PANEL_TOP)}
}

/* The text column: the heading, the name tab and portrait, then the paragraph; it alone scrolls,
   once the panel reaches its top cap, reserving the scroll track on its right. */
.ada-controls .ada-story-copy{
  flex:1 1 0;
  min-width:0;
  min-height:0;
  overflow-y:auto;
  overscroll-behavior:contain;
  scrollbar-color:${COLOURS.secondaryFace} ${COLOURS.disabledFace}
}
.ada-controls .ada-story-copy.ada-story-scrolls{
  padding-right:${units(SCROLL.gap + SCROLL.track)}
}
.ada-controls .ada-story-copy:focus-visible{${FOCUS_STYLE}
}

/* Floats stay inside, so the column's height includes a portrait taller than its text. */
.ada-controls .ada-story-text{
  display:flow-root
}

/* The chapter heading: left-aligned on the column's first line, unlike a card title. */
.ada-controls .ada-story-panel .ada-story-heading{
  margin:0 0 ${units(SPACING.gap)};
  font:${font(TYPE.heading)};
  text-align:left;
  color:${TEXT_TOKENS.title}
}

/* The speaker's name tab, as the conversation box's, a gap above the paragraph; it sits beside
   the portrait, never under it. */
.ada-controls .ada-story-panel .ada-story-tab{
  display:flow-root;
  width:max-content;
  box-sizing:border-box;
  height:${units(tab.height)};
  margin:0 0 ${units(SPACING.gap)};
  padding:0 ${units(tab.labelInset - tab.edge)};
  border:${units(tab.edge)} solid ${CONVERSATION_BOX.panel.ink};
  border-radius:${units(tab.radius)};
  font:${font(TYPE.label)};
  line-height:${units(tab.height - 2 * tab.edge)};
  white-space:nowrap;
  color:${CONVERSATION_BOX.panel.ink}
}

.ada-controls .ada-story-panel .ada-story-paragraph{
  margin:0;
  font:${font(TYPE.story)};
  color:${TEXT_TOKENS.label}
}

/* The 68 frame: a 2 ink edge round the navy face, the 32 sheet at 2x inside, floated on the
   column's top: at the inner right for every speaker but Ada, at the inner left for Ada; never
   mirrored. The tab and paragraph wrap beside it, a gap away, then take the full measure. */
.ada-controls .ada-story-frame{
  float:right;
  box-sizing:border-box;
  width:${units(STORY_PANEL.portrait.frame)};
  height:${units(STORY_PANEL.portrait.frame)};
  margin:0 0 ${units(SPACING.rowGap)} ${units(SPACING.gap)};
  border:${units(PORTRAIT_EDGE)} solid ${CONVERSATION_BOX.panel.ink};
  background:${CONVERSATION_BOX.portrait.face}
}
.ada-controls .ada-story-text[data-side="left"] .ada-story-frame{
  float:left;
  margin:0 ${units(SPACING.gap)} ${units(SPACING.rowGap)} 0
}

.ada-controls .ada-story-portrait{
  display:block;
  width:${units(PORTRAIT_IMAGE)};
  height:${units(PORTRAIT_IMAGE)};
  image-rendering:pixelated
}
${STORY_PORTRAIT_RULES}

/* The choice column: the choices stacked from its top, a full-row named action, then the page
   controls on its bottom, small buttons SMALL_BUTTON_GAP apart in every direction. A 1 rule in
   the card rim runs the full inner height in the middle of the column gap. */
.ada-controls .ada-story-choice-column{
  flex:0 0 ${CHOICE_WIDTH};
  min-height:0;
  position:relative;
  display:flex;
  flex-direction:column;
  gap:${units(SMALL_BUTTON_GAP)}
}
.ada-controls .ada-story-choice-column::before{
  content:"";
  position:absolute;
  top:0;
  bottom:0;
  left:${units(-(columnGap + rule.width) / 2)};
  width:${units(rule.width)};
  background:${rule.colour}
}

/* The choices stack from the column's top. A page past Gameplay's limits, whose page controls
   would fall below the panel at its top cap, scrolls its choices in their own region, reserving
   the scroll track, with the page controls fixed below. Other pages never scroll them, so the
   press areas past their faces stay unclipped. */
.ada-controls .ada-story-choices{
  display:flex;
  flex-direction:column;
  gap:${units(SMALL_BUTTON_GAP)}
}
.ada-controls .ada-story-choices.ada-story-scrolls{
  flex:0 1 auto;
  min-height:0;
  overflow-y:auto;
  overscroll-behavior:contain;
  scrollbar-color:${COLOURS.secondaryFace} ${COLOURS.disabledFace};
  padding-right:${units(SCROLL.gap + SCROLL.track)}
}
.ada-controls .ada-story-choices > .ada-button{
  flex:none;
  width:100%
}

/* The page controls are the shared action footer at the column's bottom, its faces placed by
   storyControls. */
.ada-controls .ada-story-controls{
  flex:none;
  margin-top:auto
}
.ada-controls .ada-story :is(.ada-story-choice-column,.ada-story-choices){
  row-gap:${units(STORY_CHOICE_GAP)}
}

.ada-controls .ada-story-panel[data-topic-page] :is(.ada-story-choice-column,.ada-story-choices){
  row-gap:${units(SPACING.gap)}
}
.ada-controls .ada-story-panel[data-topic-page] .ada-story-choices > .ada-button,
.ada-controls .ada-story-panel[data-topic-page] .ada-story-controls > .ada-footer-face > .ada-button{
  padding-inline:${units(SPACING.rowGap)}
}

/* Story navigation keeps its existing focus cue on the native button's painted face. */
.ada-controls .ada-story .ui-standard-button:focus-visible > .ui-button-face{
  background-color:transparent;
  color:inherit;
  forced-color-adjust:inherit
}

/* Keep the sprite edges and show a distinct press cue even when keyboard focus is visible. */
${PRESSED_STORY_BUTTON}{
  background-color:${TEXT_TOKENS.buttonLabel};
  background-image:none;
  background-clip:padding-box;
  border-image-slice:${BUTTON_SLICE.top} ${BUTTON_SLICE.right} ${BUTTON_SLICE.bottom} ${BUTTON_SLICE.left};
  color:${TEXT_TOKENS.label}
}
@media (forced-colors:active){
  ${PRESSED_STORY_BUTTON}{
    forced-color-adjust:none;
    background-color:ButtonText;
    color:ButtonFace
  }
}

/* Skip, apart from page navigation, in the HUD row left of the settings button (STORY_SKIP), or
   on the HUD rect's top-right corner while the settings button is hidden. */
.ada-controls .ada-story-skip{
  position:absolute;
  top:${fromHudEdge("top", STORY_SKIP.top)};
  right:${fromHudEdge("right", STORY_SKIP.right.besideSettings)}
}
.ada-controls.ada-no-settings-button .ada-story-skip{
  right:${fromHudEdge("right", STORY_SKIP.right.corner)}
}
.ada-controls .ada-story-half > .ada-story-skip{
  right:var(${HALF_ACTION_RIGHT})
}


`;

/** How a page's Previous and primary share the choice column's bottom. */
export type StoryControlsLayout = "below" | "beside" | "halves";

/** A page's page controls: whether they page plainly (Next, no named action) or end a topic list. */
export interface StoryControlsPage {
  readonly linear: boolean;
  readonly topic: boolean;
}

// The paging row's gaps: Next STORY_CHOICE_GAP from Previous and below it when stacked.
const LINEAR_GAP = { name: "story-linear", row: STORY_CHOICE_GAP, stack: STORY_CHOICE_GAP };
// A named action's row, once storyControlsLayout has found that it fits beside Previous.
const NAMED_GAP = { name: "story-named", row: 0, stack: STORY_CHOICE_GAP };
// A topic list's tracks, SPACING.gap apart.
const TOPIC_GAP = { name: "story-topic", row: SPACING.gap, stack: STORY_CHOICE_GAP };

/**
 * The page controls' layout in a choice column `column` wide, from Previous's and the primary's
 * own widths, in logical px (art/layout.md "Named action"): halves while the primary fits its half,
 * beside Previous while both fit the column with SMALL_BUTTON_GAP between, else below Previous.
 */
export function storyControlsLayout(
  column: number,
  previous: number,
  primary: number,
): StoryControlsLayout {
  if (Math.max(previous, primary) <= (column - SMALL_BUTTON_GAP) / 2 + 0.5) {
    return "halves";
  }
  return previous + SMALL_BUTTON_GAP + primary <= column + 0.5 ? "beside" : "below";
}

/**
 * The page controls' faces on the shared action footer in a choice column `room` wide, whole
 * logical px, from Previous's and the primary's measured sizes (the primary's already wrapped at
 * the column), each shown or not. A row's faces share its tallest height. Plain paging keeps
 * Previous at the left and Next at the right. A named action takes its half or sits beside
 * Previous at the right while they fit (storyControlsLayout), else fills the column below
 * Previous, which fills it too; a lone named action centres. On a topic list every shown face
 * fills its track: Previous STORY_TOPIC_PREVIOUS_SHARE of the column, at least
 * STORY_TOPIC_PREVIOUS_MIN, and the named action the rest past SPACING.gap.
 */
export function storyControls(
  page: StoryControlsPage,
  room: number,
  measured: readonly [ButtonSize, ButtonSize],
  shown: readonly [boolean, boolean],
  heightAt: (index: number, width: number) => number,
): FooterArrangement & { readonly layout: StoryControlsLayout } {
  const [previous, primary] = measured;
  const both = shown[0] && shown[1];
  const row = (sizes: readonly [ButtonSize, ButtonSize]): [ButtonSize, ButtonSize] => {
    const height = both ? Math.max(sizes[0].height, sizes[1].height) : 0;
    return both
      ? [
          { ...sizes[0], height },
          { ...sizes[1], height },
        ]
      : [sizes[0], sizes[1]];
  };
  if (page.topic) {
    const left = Math.round(Math.max(STORY_TOPIC_PREVIOUS_MIN, STORY_TOPIC_PREVIOUS_SHARE * room));
    if (shown[0]) {
      const right = Math.max(1, room - left - SPACING.gap);
      return {
        gap: TOPIC_GAP,
        layout: "halves",
        sizes: row([
          { height: heightAt(0, left), width: left },
          { height: heightAt(1, right), width: right },
        ]),
      };
    }
    return {
      gap: TOPIC_GAP,
      layout: "halves",
      sizes: [previous, shown[1] ? { height: heightAt(1, room), width: room } : primary],
    };
  }
  if (page.linear || !both) {
    return { gap: LINEAR_GAP, layout: "halves", sizes: row([previous, primary]) };
  }
  const layout = storyControlsLayout(room, previous.width, primary.width);
  return layout === "below"
    ? { axis: "stack", gap: NAMED_GAP, layout }
    : { gap: NAMED_GAP, layout, sizes: row([previous, primary]) };
}

/**
 * A storybook page: the full location background with its bottom spread of text and choices,
 * with Skip apart at the top right on every page but the story run's end and the sleep scene.
 * The text column holds the chapter heading, the speaker's tab and portrait, then the paragraph;
 * the choice column holds the choices and the page controls: Previous (left), disabled on the
 * run's first page, and Next (right), absent on a choice page, showing a page's named action in
 * its slot or on its own row when the action is too wide. A topic list keeps all questions and
 * offers a named exit. Each background keeps one placement for the story run,
 * anchored on the run's tallest page on it. Between two pages whose images Art's story
 * transition joins (Ada's room to aboard), the panel hides while its frames play.
 */
export function createStorybook(root: HTMLElement, options: StoryOptions) {
  const { labels } = options;
  const layer = document.createElement("div");
  layer.className = "ada-story";
  layer.hidden = true;
  const artWindow = document.createElement("div");
  artWindow.className = "ada-story-art-window";
  const background = document.createElement("div");
  background.className = "ada-story-background";
  const [base, incoming] = [0, 1].map(() => {
    const image = document.createElement("div");
    image.className = "ada-story-art";
    background.append(image);
    return image;
  }) as [HTMLDivElement, HTMLDivElement];
  incoming.style.opacity = "0";
  // An aboard page's ship on the base canvas, under the overlays (the holodisk frames).
  const aboardShip = document.createElement("div");
  aboardShip.className = "ada-story-ship";
  aboardShip.hidden = true;
  base.append(aboardShip);
  // Overlays draw over the base image, by id: a composite's at full, the overnight's as it plays.
  const overlays = new Map<string, HTMLDivElement>();
  const panel = document.createElement("section");
  panel.className = "ada-card ada-story-panel";
  panel.setAttribute("role", "region");
  // The text column scrolls on its own past the top cap.
  const copy = document.createElement("div");
  copy.className = "ada-story-copy";
  const text = document.createElement("div");
  text.className = "ada-story-text";
  const heading = document.createElement("h2");
  heading.className = "ada-story-heading";
  const portraitFrameNode = document.createElement("div");
  portraitFrameNode.className = "ada-story-frame";
  portraitFrameNode.setAttribute("aria-hidden", "true");
  const face = document.createElement("span");
  face.className = "ada-story-portrait";
  const speaker = document.createElement("p");
  speaker.className = "ada-story-tab";
  const paragraph = document.createElement("p");
  paragraph.className = "ada-story-paragraph";
  const column = document.createElement("div");
  column.className = "ada-story-choice-column";
  const choices = document.createElement("div");
  choices.className = "ada-story-choices";
  let disposed = false;
  const navigationAction = (id: "skip" | "previous" | "next", label: string, run: () => void) => {
    const action = createStandardTextAction(root, label, {
      availability: (button) =>
        button?.disabled
          ? { kind: "disabled" }
          : button?.hidden
            ? { kind: "omitted" }
            : { kind: "available" },
      current: () => !disposed,
      run,
      separateFace: true,
    });
    const button = action.element;
    const primary = id === "next";
    button.dataset.action = `story-${id}`;
    button.classList.toggle("ada-primary", primary);
    setButtonRole(primary ? "primary" : "secondary", button);
    return action;
  };
  const skipAction = navigationAction("skip", labels.skip, () => options.onSkip());
  const previousAction = navigationAction("previous", labels.previous, () => options.onPrevious());
  const nextAction = navigationAction("next", labels.next, () => options.onNext());
  const skip = skipAction.element;
  const previous = previousAction.element;
  const next = nextAction.element;
  skip.classList.add("ada-compact", "ada-story-skip");
  previous.classList.add("ada-story-button");
  next.classList.add("ada-story-button");
  const navigationActions = [skipAction, previousAction, nextAction];
  // The page controls, Previous then the primary, each on its own face of the shared action
  // footer, which keeps them in screen order: Previous first in either layout.
  const previousFace = createFooterFace(previous);
  const nextFace = createFooterFace(next);
  let controlsPage: StoryControlsPage = { linear: true, topic: false };
  const controlsFooter = createActionFooter(
    document,
    {
      arrange: ([previousSize, primarySize], room, heightAt) => {
        const arranged = storyControls(
          controlsPage,
          room,
          [previousSize!, primarySize!],
          [!previous.hidden, !next.hidden],
          heightAt,
        );
        controls.classList.toggle("ada-story-beside", arranged.layout === "beside");
        controls.classList.toggle("ada-story-wide", arranged.layout === "below");
        return arranged;
      },
      className: "ada-story-controls",
      fill: true,
      room: () => Math.floor(frameSize(column).width / readViewUnit(column) + 1e-3),
      shown: () => controls.isConnected && !layer.hidden && !panel.hidden && !controls.hidden,
      stackFill: true,
      wrap: true,
    },
    () => [
      { button: previous, edge: "start", role: "secondary" },
      {
        button: next,
        ...(controlsPage.linear ? { edge: "end" as const } : {}),
        role: "primary",
      } satisfies FooterAction,
    ],
  );
  const controls = controlsFooter.element;
  const panelContainers: Readonly<Record<StoryPanelContainer, HTMLElement>> = {
    body: text,
    card: panel,
    column,
    controls,
    copy,
    portrait: portraitFrameNode,
  };
  const panelNative: Readonly<Record<StoryPanelNative, HTMLElement>> = {
    choices,
    face,
    next: nextFace,
    previous: previousFace,
    speaker,
    title: heading,
    words: paragraph,
  };
  const panelArrangement = mountLayout<StoryPanelSchema>(
    {
      components: {
        container: {
          create: (id) => ({
            dispose() {},
            element: panelContainers[id],
            slots: { children: panelContainers[id] },
            update() {},
          }),
          slots: ["children"],
        },
        native: {
          create: (id) => ({ dispose() {}, element: panelNative[id], slots: {}, update() {} }),
          slots: [],
        },
      },
      host: document.createElement("div"),
    },
    storyPanelTree(),
  );
  artWindow.append(background);
  layer.append(artWindow, panel, skip);
  let preload: StoryImagePreload = preloadStoryImages([]);
  // Bumped as each page shows, so a holodisk start that waited on its decodes plays only if its
  // page still shows.
  let showing = 0;
  try {
    assertAdaActionMetadata(layer);
    // Keep the page first in the controls layer so Settings draws and presses above it.
    root.prepend(layer);
    assertAdaActionBindings(layer);
  } catch (error) {
    for (const action of navigationActions) {
      action.dispose();
    }
    controlsFooter.dispose();
    panelArrangement.dispose();
    layer.remove();
    throw error;
  }
  let choiceActions: ReturnType<typeof createStandardTextAction>[] = [];
  const forgetChoices = () => {
    for (const action of choiceActions) {
      action.dispose();
    }
    choiceActions = [];
  };
  // The model owns the overnight skip delay; each displayed page owns its action identity.
  let sleepAction: ReturnType<typeof bindAdaAction> | undefined;
  const forgetSleep = () => {
    sleepAction?.dispose();
    sleepAction = undefined;
    delete background.dataset.action;
  };
  let art: StoryArt = {
    aboard: null,
    backgrounds: {},
    bases: {},
    canvases: {},
    composites: {},
    holodisk: null,
    overnight: null,
    subjects: {},
    thumbnails: {},
    transitions: [],
  };
  // What the layer last showed; re-rendering only on a change keeps each button across frames.
  let shown = "";
  let shownKey: Background | null = null;
  let lastPage: StoryPageView | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let fade: Animation | undefined;
  let rendered: StoryPageView | null = null;
  let backdropShown: Background | null = null;
  // The story run measured, and its tallest page's panel top on each background, logical px.
  let measuredRun = "";
  let stripTops = new Map<Background, number>();
  // The speaking loop's timer while a looping speaker's page shows.
  let portraitTimer: ReturnType<typeof setInterval> | undefined;
  const stopPortrait = () => {
    clearInterval(portraitTimer);
    portraitTimer = undefined;
  };
  // Runs the page speaker's speaking loop while the page shows.
  const playPortrait = (page: StoryPageView) => {
    stopPortrait();
    const portrait = storyPortrait(page.speaker);
    if (!portrait) {
      return;
    }
    let ticks = 0;
    const draw = () => {
      const index = storyPortraitFrame(
        options.reducedMotion(),
        portrait,
        (ticks * SPEAKING_FRAME_MS) / 1000,
      );
      face.dataset.frame = String(index);
      face.style.backgroundPositionX = units(-index * PORTRAIT_IMAGE);
    };
    draw();
    const compact = Object.hasOwn(COMPACT_PORTRAITS, portrait.speaker)
      ? COMPACT_PORTRAITS[portrait.speaker as keyof typeof COMPACT_PORTRAITS]
      : undefined;
    if (compact && "speaking" in compact) {
      portraitTimer = setInterval(() => {
        ticks += 1;
        draw();
      }, SPEAKING_FRAME_MS);
    }
  };
  // Lays a page's content into the panel: heading, tab and portrait on their side, paragraph,
  // choices and page controls, the named action on its own row when it does not fit its half,
  // and the text column's scroll reserve when it scrolls. Returns the choice buttons.
  const fill = (page: StoryPageView): HTMLButtonElement[] => {
    panel.classList.toggle("ada-story-room", page.room === true);
    panel.toggleAttribute("data-topic-page", page.topicList === true);
    heading.hidden = !page.heading;
    heading.textContent = page.heading ?? "";
    speaker.hidden = !page.speaker;
    speaker.textContent = storySpeakerName(page.speaker ?? "");
    speaker.style.background = page.speaker ? storyTabColour(page.speaker) : "";
    paragraph.hidden = page.text === "";
    paragraph.textContent = page.text;
    const portrait = storyPortrait(page.speaker);
    portraitFrameNode.hidden = portrait === null;
    text.dataset.side = portrait?.side ?? "right";
    if (portrait) {
      face.dataset.speaker = portrait.speaker;
      selectPortraitCrop(face, STORY_PORTRAITS[portrait.speaker]);
      const index = storyPortraitFrame(options.reducedMotion(), portrait, 0);
      face.dataset.frame = String(index);
      face.style.backgroundPositionX = units(-index * PORTRAIT_IMAGE);
    } else {
      delete face.dataset.speaker;
      selectPortraitCrop(face, undefined);
    }
    panel.setAttribute("aria-label", page.heading ?? page.speaker ?? page.text);
    const actions: typeof choiceActions = [];
    let buttons: HTMLButtonElement[];
    try {
      buttons = (page.choices ?? []).map(({ completed, label }, index) => {
        const action = createStandardTextAction(root, label, {
          availability: (button) =>
            button?.disabled ? { kind: "disabled" } : { kind: "available" },
          current: () => !disposed,
          run: () => options.onChoose(index),
        });
        const button = action.element;
        button.classList.add("ada-story-button");
        button.dataset.action = "story-choice";
        button.dataset.choice = String(index);
        if (completed) {
          showDialogueChoiceStatus(button, label, "completed");
        }
        button.hidden = true;
        actions.push(action);
        assertAdaActionMetadata(button);
        return button;
      });
      forgetChoices();
      choices.replaceChildren(...buttons);
      if (buttons.length > 0) {
        assertAdaActionBindings(choices);
      }
    } catch (error) {
      for (const action of actions) {
        action.dispose();
      }
      rejectPage();
      throw error;
    }
    choiceActions = actions;
    for (const button of buttons) {
      button.hidden = false;
    }
    choices.hidden = buttons.length === 0;
    previous.hidden = !page.canGoBack;
    previousFace.hidden = previous.hidden;
    previousAction.setLabel(page.previousAction ?? labels.previous);
    controls.hidden = !page.canGoBack && !page.next;
    controls.classList.toggle("ada-story-no-previous", !page.canGoBack);
    controls.classList.toggle("ada-story-no-next", !page.next);
    const linear = page.next && !page.action;
    controls.classList.toggle("ada-story-linear", linear);
    next.hidden = !page.next;
    nextFace.hidden = next.hidden;
    nextAction.setLabel(page.action ?? labels.next);
    // A named action too wide for its half sits beside Previous when both fit at their own widths,
    // else on the column's full row below it (storyControls).
    controlsPage = { linear, topic: page.topicList === true };
    controls.classList.remove("ada-story-beside", "ada-story-wide");
    controlsFooter.fit();
    // A page past Gameplay's limits scrolls its choices, the page controls fixed below: one whose
    // page controls fall below the choice column at the panel's top cap.
    choices.classList.remove("ada-story-scrolls");
    const bottom = (element: Element) => {
      const box = frameBoxIn(layer, element);
      return box.y + box.height;
    };
    const overflows = bottom(controls) > bottom(column) + 0.5;
    choices.classList.toggle("ada-story-scrolls", overflows);
    // Only the text column scrolls, focusable while it does, past the panel's top cap.
    copy.classList.remove("ada-story-scrolls");
    const scrolls = copy.scrollHeight > copy.clientHeight + 1;
    copy.classList.toggle("ada-story-scrolls", scrolls);
    if (scrolls) {
      copy.tabIndex = 0;
    } else {
      copy.removeAttribute("tabindex");
    }
    return buttons;
  };
  // The logical view and the panel's top in it, as laid out now.
  const viewSize = () => {
    const unit = readViewUnit(panel);
    return {
      height: background.clientHeight / unit,
      unit,
      width: background.clientWidth / unit,
    };
  };
  const panelTop = (unit: number) => frameBoxIn(layer, panel).y / unit;
  // The background a key is placed as: a composite's base, else itself.
  const anchorOf = (key: Background): Background => art.bases[key] ?? key;
  // The background whose run strip a key uses: every variant of Ada's room shares one.
  const stripOf = (key: Background): Background => (isBedroom(key) ? "adaRoom" : anchorOf(key));
  // Measures each page of the story run in the panel, keeping the highest panel top on each
  // background: the run's anchor for it, so the background never moves between its pages. The
  // background's `data-strips` holds them, logical px by strip background, for the browser checks.
  const measureRun = (page: StoryPageView) => {
    const run = page.run;
    if (!run || layer.hidden) {
      return;
    }
    measuredRun = run.id;
    const { unit } = viewSize();
    const panelHidden = panel.hidden;
    panel.hidden = false;
    const tops = new Map<Background, number>();
    for (const runPage of run.pages.filter(({ sleep }) => !sleep)) {
      fill(tallestView(runPage));
      const top = panelTop(unit);
      const strip = stripOf(runPage.background);
      tops.set(strip, Math.min(tops.get(strip) ?? top, top));
    }
    panel.hidden = panelHidden;
    stripTops = tops;
    background.dataset.strips = JSON.stringify(Object.fromEntries(tops));
  };
  // The story camera for a background: its subject box centred in the strip above the run's
  // tallest panel on it, or in the whole view while no panel shows, clamped to keep cover. An
  // alias shares its base's strip and frames its own subject box, or its base's without one; a
  // backdrop without a page centres its canvas.
  const placement = (key: Background, anchored: boolean): Rect => {
    const { height, width } = viewSize();
    const panelShown = rendered !== null && rendered.sleep !== true;
    const stripTop = anchored && panelShown ? (stripTops.get(stripOf(key)) ?? null) : null;
    return storyCamera({ height, width }, stripTop, {
      canvas: art.canvases[key] ?? STORY_BACKGROUND,
      subject: anchored ? (art.subjects[key] ?? art.subjects[anchorOf(key)] ?? null) : null,
    });
  };
  const place = (node: HTMLDivElement, key: Background, anchored: boolean) => {
    const { height, width, x, y } = placement(key, anchored);
    Object.assign(node.style, {
      height: units(height),
      left: units(x),
      top: units(y),
      width: units(width),
    });
  };
  // Copies one frame's camera to the other, so a cross-fade draws both with one camera.
  const keepPlacement = (from: HTMLDivElement, to: HTMLDivElement) => {
    const { height, left, top, width } = from.style;
    Object.assign(to.style, { height, left, top, width });
  };
  // A cross-fade frame keeps the base's camera; one on a canvas of another size, such as aboard
  // after the house, takes its own.
  const placeStep = (node: HTMLDivElement, url: string | null) => {
    const key = url === null ? null : storyBackgroundKey(art.backgrounds, shownKey, url);
    const canvas = key ? art.canvases[key] : undefined;
    const current = shownKey ? art.canvases[shownKey] : undefined;
    if (
      key &&
      canvas &&
      current &&
      (canvas.width !== current.width || canvas.height !== current.height)
    ) {
      place(node, key, true);
    } else if (node !== base) {
      keepPlacement(base, node);
    }
  };
  const image = (url: string | null | undefined) => (url ? `url('${url}')` : "");
  const placeOverlay = createStoryOverlay;
  const overlayFor = (overlay: StoryOverlay): HTMLDivElement => {
    let node = overlays.get(overlay.id);
    if (!node) {
      node = placeOverlay(overlay);
      base.append(node);
      overlays.set(overlay.id, node);
    }
    return placeOverlay(overlay, node);
  };
  // An incoming background's overlays, inside the incoming image so they fade in with it.
  const showIncomingOverlays = (shown: readonly StoryOverlay[]) => {
    incoming.replaceChildren(...shown.map((overlay) => placeOverlay(overlay)));
  };
  // Shows these overlays at the given opacity and hides every other.
  const showOverlays = (shown: readonly StoryOverlay[], opacity: number) => {
    const ids = new Set(shown.map(({ id }) => id));
    for (const [id, node] of overlays) {
      node.hidden = !ids.has(id);
    }
    for (const overlay of shown) {
      const node = overlayFor(overlay);
      node.hidden = false;
      node.style.opacity = String(opacity);
    }
  };
  const setBackground = (key: Background, anchored: boolean) => {
    shownKey = key;
    background.dataset.background = key;
    base.style.backgroundImage = image(art.backgrounds[key]);
    place(base, key, anchored);
    showOverlays(art.composites[key] ?? [], 1);
  };
  // The overnight sequence's running animations and step timer.
  let nightTimer: ReturnType<typeof setTimeout> | undefined;
  let nightAnimations: Animation[] = [];
  const stopNight = () => {
    clearTimeout(nightTimer);
    nightTimer = undefined;
    showIncomingOverlays([]);
    for (const animation of nightAnimations) {
      animation.cancel();
    }
    nightAnimations = [];
  };
  // Each step in turn (art/storybook.md "Sequence"): an overlay fades in linearly and holds, a
  // breath runs the overlay's alpha through one cosine, and a background cross-fades the whole
  // picture and ends the overlays. The morning draws at its own page's placement.
  const playNight = (steps: readonly OvernightStep[], index = 0): void => {
    const step = steps[index];
    if (!step) {
      return;
    }
    let ms: number;
    if (step.kind === "overlay") {
      const node = overlayFor(step.overlay);
      node.hidden = false;
      node.style.opacity = "1";
      if (step.fadeMs > 0) {
        nightAnimations.push(
          node.animate([{ opacity: 0 }, { opacity: 1 }], {
            duration: step.fadeMs,
            easing: "linear",
          }),
        );
      }
      ms = step.fadeMs + step.holdMs;
    } else if (step.kind === "breath") {
      const node = overlayFor(step.overlay);
      node.hidden = false;
      node.style.opacity = "0";
      nightAnimations.push(
        node.animate(breathKeyframes(BREATH_SAMPLES), { duration: step.ms, easing: "linear" }),
      );
      ms = step.ms;
    } else {
      // Each environment step fades in at the base's camera, including the initial night hold.
      incoming.style.backgroundImage = image(step.url);
      placeStep(incoming, step.url);
      showIncomingOverlays(step.overlays);
      if (step.fadeMs > 0) {
        nightAnimations.push(
          incoming.animate([{ opacity: 0 }, { opacity: 1 }], {
            duration: step.fadeMs,
            easing: "linear",
            fill: "forwards",
          }),
        );
      } else {
        // A zero-duration fade is a cut at the start of the hold.
        base.style.backgroundImage = image(step.url);
        keepPlacement(incoming, base);
        showOverlays(step.overlays, 1);
        incoming.style.backgroundImage = "";
        showIncomingOverlays([]);
      }
      ms = step.fadeMs + step.holdMs;
    }
    nightTimer = setTimeout(() => {
      if (step.kind === "background") {
        base.style.backgroundImage = image(step.url);
        keepPlacement(incoming, base);
        showOverlays(step.overlays, 1);
        incoming.style.backgroundImage = "";
        showIncomingOverlays([]);
      }
      for (const animation of nightAnimations.splice(0)) {
        animation.cancel();
      }
      playNight(steps, index + 1);
    }, ms);
  };
  // The sleep page plays Art's overnight sequence from the night: its overlays start clear.
  const startNight = (page: StoryPageView | null) => {
    stopNight();
    const overnight = art.overnight;
    if (!page?.sleep || !overnight) {
      return;
    }
    base.style.backgroundImage = image(overnight.from);
    showOverlays(overnight.overlays, 0);
    playNight(overnightSteps(overnight, options.reducedMotion()));
  };
  // The holodisk page plays Art's holodisk frames over aboard, each fading in over the last; on
  // the next page the frame last shown fades out over exitFadeMs.
  const startHolodisk = (page: StoryPageView | null, exit: StoryOverlay | null) => {
    const holodisk = art.holodisk;
    if (!holodisk) {
      return;
    }
    if (page?.holodisk) {
      for (const overlay of holodisk.overlays) {
        const node = overlayFor(overlay);
        node.hidden = false;
        node.style.opacity = "0";
      }
      // The frames swap without fades, so they play once all four have decoded.
      const shown = showing;
      void preload.ready(holodisk.overlays.map((overlay) => overlay.url)).then(() => {
        if (!disposed && shown === showing) {
          playNight(overnightSteps(holodisk, options.reducedMotion()));
        }
      });
      return;
    }
    if (!exit || holodisk.exitFadeMs <= 0) {
      return;
    }
    const node = overlayFor(exit);
    node.hidden = false;
    node.style.opacity = "0";
    nightAnimations.push(
      node.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: holodisk.exitFadeMs,
        easing: "linear",
      }),
    );
    nightTimer = setTimeout(() => {
      node.hidden = true;
      stopNight();
    }, holodisk.exitFadeMs);
  };
  // The holodisk frame on top as the holodisk page leaves, for its exit fade.
  const holodiskFrame = (): StoryOverlay | null =>
    art.holodisk?.overlays.findLast((overlay) => {
      const node = overlays.get(overlay.id);
      return node !== undefined && !node.hidden && node.style.opacity === "1";
    }) ?? null;
  // Ends a running transition step, leaving the base image as it stands.
  const stop = () => {
    clearTimeout(timer);
    timer = undefined;
    fade?.cancel();
    fade = undefined;
    incoming.style.backgroundImage = "";
    showIncomingOverlays([]);
  };
  // Each step cross-fades linearly to its image over fadeMs (0 cuts), then holds for holdMs, at
  // the outgoing page's placement; the incoming page then cuts to its own.
  const play = (steps: readonly TransitionStep[], done: () => void, index = 0): void => {
    const step = steps[index];
    if (!step) {
      done();
      return;
    }
    if (step.fadeMs > 0 && step.url === null) {
      // The aboard field and ship have no image: the picture fades out over the field.
      fade = base.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: step.fadeMs,
        easing: "linear",
        fill: "forwards",
      });
    } else if (step.fadeMs > 0) {
      incoming.style.backgroundImage = image(step.url);
      placeStep(incoming, step.url);
      showIncomingOverlays(step.overlays ?? []);
      fade = incoming.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: step.fadeMs,
        easing: "linear",
        fill: "forwards",
      });
    }
    timer = setTimeout(() => {
      base.style.backgroundImage = image(step.url);
      placeStep(base, step.url);
      showOverlays(step.overlays ?? [], 1);
      stop();
      play(steps, done, index + 1);
    }, step.fadeMs + step.holdMs);
  };
  const rejectPage = () => {
    layer.hidden = true;
    panel.hidden = true;
    skip.hidden = true;
    forgetSleep();
    forgetChoices();
    choices.replaceChildren();
    stop();
    stopNight();
    stopPortrait();
    shown = "";
    lastPage = null;
    rendered = null;
    backdropShown = null;
  };
  const auditNavigation = (buttons: readonly HTMLButtonElement[]) => {
    try {
      for (const button of buttons) {
        assertAdaActionBindings(button);
      }
    } catch (error) {
      rejectPage();
      throw error;
    }
  };
  const registerSleepAction = (page: StoryPageView) => {
    sleepAction = bindAdaAction(
      {
        click: {
          availability: () =>
            rendered === page && !background.closest("[hidden], [inert]")
              ? { kind: "available" }
              : { kind: "omitted" },
          run: () => options.onNext(),
        },
        current: () => !disposed && rendered === page && background.isConnected,
        slopPx: () => SCROLL.dragThreshold * readViewUnit(background),
      },
      background,
    );
    // This non-button surface is semantic only for the current sleep generation.
    background.dataset.action = "story-sleep";
    assertAdaActionBindings(background);
  };
  // An aboard page's title ship in its frame box on the aboard canvas, once Art's aboard data
  // places it.
  const showShip = (page: StoryPageView | null) => {
    const box = page?.aboard ? art.aboard : null;
    aboardShip.hidden = box === null;
    Object.assign(aboardShip.style, {
      height: box ? `${box.height}%` : "",
      left: box ? `${box.left}%` : "",
      top: box ? `${box.top}%` : "",
      width: box ? `${box.width}%` : "",
    });
    aboardShip.replaceChildren(
      ...(box && page?.aboard ? titleShipView(page.aboard.art, page.aboard.paint) : []),
    );
  };
  const navigationButtons = [skip, previous, next];
  const render = (
    page: StoryPageView | null,
    backdrop: Background | null,
    focusFirst: boolean,
    exit: StoryOverlay | null = null,
  ) => {
    if (page) {
      auditNavigation(navigationButtons);
    }
    const returningToRoom = rendered?.previousAction !== undefined && page?.room;
    rendered = page;
    forgetSleep();
    if (page?.sleep) {
      try {
        registerSleepAction(page);
      } catch (error) {
        rejectPage();
        throw error;
      }
    }
    layer.classList.toggle("ada-story-half", Boolean(page && !page.sleep));
    showShip(page);
    backdropShown = backdrop;
    layer.hidden = page === null && backdrop === null;
    skip.hidden = page === null || !page.canSkip;
    if (!page) {
      previous.hidden = true;
      panel.hidden = true;
      stopPortrait();
      selectPortraitCrop(face, undefined);
      if (backdrop) {
        setBackground(backdrop, false);
      }
      return;
    }
    if (page.run && page.run.id !== measuredRun) {
      measureRun(page);
    }
    panel.hidden = page.sleep === true;
    const buttons = fill(page);
    if (page.previousAction) {
      choices.scrollTop = 0;
    }
    setBackground(bedroomBackground(page.run?.pages, page.background), true);
    startNight(page);
    startHolodisk(page, exit);
    playPortrait(page);
    // Focus starts on the first choice, the default; otherwise on Next or the named action.
    if (focusFirst || buttons.length > 0) {
      focusTarget(page.room && !returningToRoom ? next : (buttons[0] ?? next));
    }
  };
  // A new view size, view scale or font re-measures the run and re-lays the page, keeping focus.
  const relayout = () => {
    if (disposed) {
      return;
    }
    if (!rendered) {
      if (backdropShown) {
        place(base, backdropShown, false);
      }
      return;
    }
    auditNavigation(navigationButtons);
    const focused = document.activeElement;
    measuredRun = "";
    measureRun(rendered);
    panel.hidden = rendered.sleep === true;
    const buttons = fill(rendered);
    place(base, rendered.background, true);
    if (focused === previous && !previous.hidden) {
      focusTarget(previous);
    } else if (focused?.closest(".ada-story-panel")) {
      const choice = focused instanceof HTMLElement ? focused.dataset.choice : undefined;
      focusTarget(choice === undefined ? next : (buttons[Number(choice)] ?? next));
    }
  };
  window.addEventListener(VIEW_SCALE_EVENT, relayout);
  window.addEventListener("resize", relayout);
  void document.fonts.ready.then(relayout);
  // Shows a page, or only a background (aboard behind the holodisk lines), or nothing. A new
  // state ends any transition still playing and shows at once.
  const show = (page: StoryPageView | null, backdrop: Background | null = null): void => {
    const signature = JSON.stringify([page && { ...page, run: page.run?.id }, backdrop]);
    if (signature === shown) {
      if (page) {
        // The retained layer might have moved while this page stayed the same.
        auditNavigation([skip]);
      }
      return;
    }
    const focusFirst = shown !== "" && page !== null;
    shown = signature;
    showing += 1;
    forgetSleep();
    const from = lastPage;
    const exit = from?.holodisk && !page?.holodisk ? holodiskFrame() : null;
    stop();
    stopNight();
    stopPortrait();
    lastPage = page;
    const steps =
      from && page
        ? transitionStepsForBackgrounds(art, options.reducedMotion(), {
            from: bedroomBackground(from.run?.pages, from.background),
            to: bedroomBackground(page.run?.pages, page.background),
          })
        : null;
    if (!steps) {
      render(page, backdrop, focusFirst, exit);
      return;
    }
    panel.hidden = true;
    skip.hidden = true;
    layer.classList.remove("ada-story-half");
    play(steps, () => render(page, backdrop, focusFirst, exit));
  };
  void loadStoryArt().then((loaded) => {
    art = loaded;
    // Fetches every image, so a page or transition frame draws without a blank. The holodisk
    // frames swap with no fade, so they are also decoded and held for the storybook's life.
    const frames = art.holodisk?.overlays.map((overlay) => overlay.url) ?? [];
    preload = preloadStoryImages(frames);
    for (const url of new Set([
      ...Object.values(art.backgrounds),
      ...Object.values(art.composites).flatMap((shown) => shown.map((overlay) => overlay.url)),
      ...(art.overnight?.overlays.map((overlay) => overlay.url) ?? []),
      ...art.transitions.flatMap(({ reducedMotion, steps }) =>
        [...steps, ...reducedMotion].flatMap((step) => [
          ...(step.url === null ? [] : [step.url]),
          ...(step.overlays?.map((overlay) => overlay.url) ?? []),
        ]),
      ),
    ])) {
      if (!frames.includes(url)) {
        new Image().src = url;
      }
    }
    if (rendered) {
      // The bases arrive with the art: the run is measured again on them.
      relayout();
      showShip(rendered);
    }
    if (shownKey && nightTimer === undefined) {
      setBackground(shownKey, rendered !== null);
    }
  });
  // Focus follows the page as it shows (art/layout.md "Storybook page"): the text column while
  // it scrolls, the choices, Previous and the primary, then the HUD row left to right: the
  // room's Menu disc at the pause place, then Skip. Tab and the arrow keys both step through it.
  const focusOrder = () => [
    ...panel.querySelectorAll<HTMLElement>("button, [tabindex]"),
    ...root.querySelectorAll<HTMLElement>(":scope > .ada-pause"),
    skip,
  ];
  const leaveForeground = registerForegroundSurface({
    active: () => layer.isConnected && !layer.hidden && !panel.hidden,
    escape: "pass-through",
    root,
    skip: () => resolveAdaForegroundAction(root, skip),
    tabTargets: focusOrder,
    targets: focusOrder,
  });
  return {
    dispose(): void {
      leaveForeground();
      disposed = true;
      forgetSleep();
      forgetChoices();
      for (const action of navigationActions) {
        action.dispose();
      }
      stop();
      stopNight();
      stopPortrait();
      selectPortraitCrop(face, undefined);
      window.removeEventListener("resize", relayout);
      window.removeEventListener(VIEW_SCALE_EVENT, relayout);
      controlsFooter.dispose();
      panelArrangement.dispose();
      layer.remove();
    },
    show,
    /** How long the sleep page lasts, from Art's overnight sequence, or null until it loads. */
    sleepSeconds(): number | null {
      return art.overnight ? overnightSeconds(art.overnight, options.reducedMotion()) : null;
    },
  };
}
