import { ACTION_GAPS } from "@andornaut/game-kit/runtime/ui/actionGroup";
import { bindActionGroupFit } from "@andornaut/game-kit/runtime/web/ui/dom/actionGroup";
import { mountLayout } from "@andornaut/game-kit/runtime/web/ui/dom/layoutTree";

import type { DialogueText } from "../../data/dialogueText.ts";
import { type DialogueCategory, TASK_COLORS } from "../../data/taskCategories.ts";
import { UNLISTED_COLOURS } from "../../data/uiColours.ts";
import { uiIconUrl } from "../../data/uiIconUrl.ts";
import {
  CONTENT_STACK,
  createFooterFace,
  createFooterGroup,
  fittedFooter,
  FOOTER_ROW,
  type FooterAction,
  innerRoom,
  stackRoom,
} from "../actionFooter.ts";
import {
  type DialoguePanelContainer,
  type DialoguePanelNative,
  type DialoguePanelSchema,
  dialoguePanelTree,
} from "../dialoguePanelTree.ts";
import { portraitBackground, selectPortraitCrop, storySpeakerName } from "../dialoguePortraits.ts";
import { DIALOGUE_TEXT_STYLE, setDialogueText } from "../dialogueText.ts";
import {
  CARD_CONTENT,
  CARD_SLICE,
  font,
  FRAME_LINE,
  SPACING,
  STORY_PANEL,
  TEXT_TOKENS,
  TYPE,
  units,
} from "../layout/index.ts";
import { readViewUnit, VIEW_SCALE_EVENT } from "../layoutDom/index.ts";
import { fitModalTitle } from "../modalTitle.ts";
import {
  STORY_CHOICE_WIDTH,
  STORY_PORTRAITS,
  storyPortrait,
  storyPortraitFrame,
  storyTabColour,
} from "../story/index.ts";

export const DIALOGUE_PANEL_STYLE = `
${DIALOGUE_TEXT_STYLE}
:is(.ada-conversation,.ada-dialogue-panel)[data-quest="story"]{
  --ada-dialogue-accent:${TASK_COLORS.story};
  --ada-dialogue-glyph:url('${uiIconUrl("map-destination")}')
}
:is(.ada-conversation,.ada-dialogue-panel)[data-quest="job"]{
  --ada-dialogue-accent:${TASK_COLORS.job};
  --ada-dialogue-glyph:url('${uiIconUrl("map-job")}')
}
:is(.ada-conversation,.ada-dialogue-panel)[data-quest="project"]{
  --ada-dialogue-accent:${TASK_COLORS.project};
  --ada-dialogue-glyph:url('${uiIconUrl("map-workshop")}')
}
.ada-conversation[data-quest] .ada-conversation-name::before,
.ada-dialogue-panel[data-quest] .ada-story-tab::before{
  content:"";
  display:inline-block;
  width:1em;
  height:1em;
  margin-inline-end:${units(SPACING.rowGap)};
  vertical-align:-0.15em;
  background:currentColor;
  mask:var(--ada-dialogue-glyph) center / contain no-repeat
}
.ada-conversation:where([data-quest]),
.ada-controls .ada-dialogue-panel[data-quest]{
  background:color-mix(in srgb, var(--ada-dialogue-accent) 21%, ${UNLISTED_COLOURS.panelFace});
  outline:${units(FRAME_LINE)} solid var(--ada-dialogue-accent);
  outline-offset:${units(-FRAME_LINE)}
}
/* A card's border-image fill paints the card face over its background, so a quest card draws its
   frame without the fill and clips the tint to the face inside the frame. */
.ada-controls .ada-card.ada-dialogue-panel[data-quest]{
  border-image-slice:${CARD_SLICE};
  background-clip:padding-box
}
.ada-controls .ada-dialogue-frame{
  position:absolute;
  inset:0;
  pointer-events:none
}
.ada-controls .ada-dialogue-panel .ada-story-choice-column{
  min-width:0
}
/* A dialog's own panel: its title is the Kit modal title, centred across the card on the
   heading's line boxes, CARD_CONTENT.padding below the card's top and above the columns, which
   take the rest; the text column alone scrolls past the panel's top cap. A story chapter
   heading stays left-aligned column content. */
.ada-controls .ada-dialogue-frame > .ada-dialogue-panel{
  display:grid;
  grid-template-columns:minmax(0,1fr) ${STORY_CHOICE_WIDTH};
  grid-template-rows:auto minmax(0,1fr);
  column-gap:${units(STORY_PANEL.columnGap)};
  row-gap:0
}
.ada-controls .ada-dialogue-frame > .ada-dialogue-panel > :is(.ada-story-copy,.ada-story-choice-column){
  grid-row:2
}
.ada-controls .ada-dialogue-frame > .ada-dialogue-panel > .ada-story-heading{
  grid-column:1 / -1;
  margin:0 0 ${units(CARD_CONTENT.padding)};
  text-align:center
}
.ada-controls .ada-dialogue-frame > .ada-dialogue-panel > .ada-story-heading.ada-activity-heading:not([hidden]){
  justify-content:center
}
.ada-controls .ada-dialogue-frame .ada-dialogue-panel .ada-story-text > .ada-story-frame{
  margin-bottom:0
}
.ada-controls .ada-station-talk .ada-story-text > .ada-story-frame{
  margin-bottom:0
}
/* The paging row is the shared action footer, at the column's bottom. */
.ada-controls .ada-dialogue-panel .ada-dialogue-controls{
  margin-top:auto
}
.ada-controls .ada-dialogue-panel .ada-dialogue-controls[hidden],
.ada-controls .ada-dialogue-panel .ada-story-choices[hidden]{
  display:none
}
.ada-controls .ada-dialogue-panel .ada-story-choices{
  flex:0 1 auto
}
.ada-controls .ada-dialogue-panel .ada-story-choices:where(:not([data-ui-layout-bounds="scroll"])){
  min-height:0;
  overflow-y:auto
}
.ada-controls .ada-dialogue-panel .ada-balance{
  font:${font(TYPE.label)}
}
/* An activity's Talk offer: its name as the heading, the Repeatable mark SPACING.gap after it,
   centred on the heading's line, or on its own line SPACING.rowGap under the name when the two
   do not fit the column (art/layout.md "Conversation card"). */
.ada-controls .ada-dialogue-panel .ada-story-heading.ada-activity-heading:not([hidden]){
  display:flex;
  flex-wrap:wrap;
  align-items:center;
  column-gap:${units(SPACING.gap)};
  row-gap:${units(SPACING.rowGap)}
}
.ada-controls .ada-activity-heading>.ada-repeatable{
  color:${TEXT_TOKENS.supporting};
  --ada-repeat-icon:${TEXT_TOKENS.label}
}
`;

export type DialogueSpeaker =
  | string
  | {
      readonly displayName: string;
      readonly portraitName: string;
    };

/**
 * Earth and space dialogues share the story panel, speaker frame, name tab and text roles.
 * Without a close X the panel is hosted in another card, which owns it: append `card` there.
 */
export function createDialoguePanel(options: {
  readonly close?: HTMLButtonElement;
  readonly scrollChoices?: boolean;
  readonly sizeChoiceColumnToActions?: boolean;
  readonly skip?: HTMLButtonElement;
  readonly title: string;
}) {
  const frame = document.createElement("div");
  frame.className = "ada-dialogue-frame";
  frame.setAttribute("role", "dialog");
  frame.setAttribute("aria-modal", "true");
  frame.setAttribute("aria-label", options.title);
  const card = document.createElement("section");
  card.className = "ada-card ada-story-panel ada-dialogue-panel";
  const copy = document.createElement("div");
  copy.className = "ada-story-copy";
  const body = document.createElement("div");
  body.className = "ada-story-text";
  const title = document.createElement("h2");
  title.className = "ada-story-heading";
  title.hidden = true;
  const portrait = document.createElement("div");
  portrait.className = "ada-story-frame";
  portrait.setAttribute("aria-hidden", "true");
  const face = document.createElement("span");
  face.className = "ada-story-portrait";
  const speaker = document.createElement("p");
  speaker.className = "ada-story-tab";
  const words = document.createElement("p");
  words.className = "ada-story-paragraph";
  const column = document.createElement("div");
  column.className = "ada-story-choice-column";
  const choices = document.createElement("div");
  choices.className = "ada-story-choices";
  // The choices: Kit's content-sized stack inside the choices region, which alone scrolls, each
  // choice on its own face.
  let choiceButtons: readonly HTMLButtonElement[] = [];
  const choiceGroup = createFooterGroup(document, "ada-story-choice-stack");
  const choiceStack = fittedFooter(
    choiceGroup,
    bindActionGroupFit(
      {
        context: () => CONTENT_STACK,
        events: [VIEW_SCALE_EVENT],
        room: stackRoom(choiceGroup.element, () => innerRoom(choices)),
        shown: () => card.isConnected && !choices.hidden,
        width: "row",
        wrap: true,
      },
      choiceGroup,
      () =>
        choiceButtons.map((button) => ({
          element: button.parentElement!,
          measure: button,
          role:
            button.getAttribute("data-ui-button-role") === "primary"
              ? ("primary" as const)
              : ("secondary" as const),
        })),
    ),
  );
  choices.append(choiceStack.element);
  let paging: readonly FooterAction[] = [];
  const footerGroup = createFooterGroup(document, "ada-dialogue-controls");
  const footer = fittedFooter(
    footerGroup,
    bindActionGroupFit(
      {
        context: () => FOOTER_ROW,
        events: [VIEW_SCALE_EVENT],
        room: options.sizeChoiceColumnToActions
          ? (shownSizes) => {
              const unit = readViewUnit(column);
              if (choices.hidden) {
                return Math.floor(column.clientWidth / unit);
              }
              const pagerWidth =
                shownSizes.reduce((width, size) => width + size.width, 0) +
                (shownSizes.length - 1) * ACTION_GAPS.standard.row;
              footerGroup.element.style.setProperty(
                "--ada-dialogue-pager-width",
                units(pagerWidth),
              );
              // Read the fractional CSS width so an exact logical row still fits at a scaled viewport.
              const width = parseFloat(getComputedStyle(column).inlineSize) || column.clientWidth;
              return Math.round(width / unit);
            }
          : "padding",
        shown: () => card.isConnected && !footerGroup.element.hidden,
        width: "row",
      },
      footerGroup,
      () =>
        paging.map(({ button, edge, role }) => ({
          element: button.parentElement!,
          measure: button,
          role,
          ...(edge === undefined ? {} : { edge }),
        })),
    ),
  );
  const controls = footer.element;
  const { close } = options;
  const containers: Readonly<Record<DialoguePanelContainer, HTMLElement>> = {
    body,
    card,
    column,
    copy,
    frame,
    portrait,
  };
  const nativeNodes: Readonly<
    Record<Exclude<DialoguePanelNative, "skip">, HTMLElement | undefined>
  > = {
    choices,
    close,
    controls,
    face,
    speaker,
    title,
    words,
  };
  const arrangement = mountLayout<DialoguePanelSchema>(
    {
      components: {
        container: {
          create: (id) => ({
            dispose() {},
            element: containers[id],
            slots: { children: containers[id] },
            update() {},
          }),
          slots: ["children"],
        },
        native: {
          create: (id) => {
            const element = id === "skip" ? options.skip : nativeNodes[id];
            if (!element) {
              throw new Error(`Missing dialogue ${id === "skip" ? "Skip" : "close"} button`);
            }
            return { dispose() {}, element, slots: {}, update() {} };
          },
          slots: [],
        },
      },
      host: document.createElement("div"),
    },
    dialoguePanelTree(options.skip !== undefined, close !== undefined, options.scrollChoices),
  );
  let disposed = false;
  const fit = (): void => {
    if (disposed || !card.isConnected) {
      return;
    }
    for (const face of [...controls.children, ...choiceStack.element.children]) {
      (face as HTMLElement).hidden = face.querySelector("button")!.hidden;
    }
    controls.hidden = !Array.from(controls.children).some(
      (child) => !(child as HTMLElement).hidden,
    );
    choices.hidden = !choiceButtons.some((button) => !button.hidden);
    fitModalTitle(title);
    choiceStack.fit();
    footer.fit();
    const scrolls = copy.scrollHeight > copy.clientHeight + 1;
    copy.classList.toggle("ada-story-scrolls", scrolls);
    copy.tabIndex = scrolls ? 0 : -1;
  };
  const view = frame.ownerDocument.defaultView;
  view?.addEventListener(VIEW_SCALE_EVENT, fit);
  void frame.ownerDocument.fonts?.ready.then(fit);
  return {
    body,
    card,
    choices,
    close,
    controls,
    dispose(): void {
      disposed = true;
      selectPortraitCrop(face, undefined);
      view?.removeEventListener(VIEW_SCALE_EVENT, fit);
      choiceStack.dispose();
      footer.dispose();
      arrangement.dispose();
    },
    fit,
    frame,
    /** Replaces the choices, each on its own face of the choice stack; fit places them. */
    setChoices(buttons: readonly HTMLButtonElement[]): void {
      choiceButtons = buttons;
      choiceStack.element.replaceChildren(...buttons.map(createFooterFace));
    },
    /** Replaces the paging buttons, each on its own footer face; fit places them. */
    setControls(actions: readonly FooterAction[]): void {
      paging = actions;
      controls.replaceChildren(
        ...actions.map(({ button, edge }) => {
          const face = createFooterFace(button);
          if (edge) {
            face.dataset.dialogueEdge = edge;
          }
          return face;
        }),
      );
    },
    showLine(
      name: DialogueSpeaker | undefined,
      text: DialogueText,
      category?: DialogueCategory,
    ): void {
      if (category) {
        card.dataset.quest = category;
      } else {
        delete card.dataset.quest;
      }
      const displayName =
        typeof name === "object" ? name.displayName : storySpeakerName(name ?? "");
      const portraitName = typeof name === "object" ? name.portraitName : name;
      const resolved = storyPortrait(portraitName);
      portrait.hidden = resolved === null;
      speaker.hidden = !displayName;
      speaker.textContent = displayName;
      speaker.style.background = portraitName ? storyTabColour(portraitName) : "";
      setDialogueText(words, text);
      words.hidden = (typeof text === "string" ? text : text.text) === "";
      body.dataset.side = resolved?.side ?? "right";
      const sheet = resolved ? STORY_PORTRAITS[resolved.speaker] : undefined;
      selectPortraitCrop(face, sheet);
      if (resolved) {
        if (sheet) {
          face.dataset.speaker = resolved.speaker;
          face.style.background = portraitBackground(
            sheet,
            STORY_PANEL.portrait.image,
            storyPortraitFrame(true, resolved, 0),
          );
        }
      }
    },
    title,
  };
}
