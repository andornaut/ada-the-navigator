import { ACTION_GAPS } from "@andornaut/game-kit/runtime/ui/actionGroup";
import {
  type ActionGroupView,
  bindActionGroupFit,
} from "@andornaut/game-kit/runtime/web/ui/dom/actionGroup";
import type { ButtonAppearance } from "@andornaut/game-kit/runtime/web/ui/dom/button";
import { setButtonRole } from "@andornaut/game-kit/runtime/web/ui/dom/buttonLayout";
import { createHostedDialoguePanel } from "@andornaut/game-kit/runtime/web/ui/dom/dialoguePanel";
import { layoutBorderBoxSize } from "@andornaut/game-kit/runtime/web/ui/dom/layoutSize";

import { CONTENT } from "../data/content.ts";
import type { DialogueText } from "../data/dialogueText.ts";
import { type DialogueCategory, TASK_COLORS } from "../data/taskCategories.ts";
import { UNLISTED_COLOURS } from "../data/uiColours.ts";
import { uiIconUrl } from "../data/uiIconUrl.ts";
import {
  CONTENT_STACK,
  createFooterFace,
  createFooterGroup,
  fittedFooter,
  innerRoom,
  stackRoom,
} from "./actionFooter.ts";
import { adaActions } from "./actions/index.ts";
import {
  portraitBackground,
  selectPortraitCrop,
  STORY_PORTRAITS,
  storyPortrait,
  storyPortraitFrame,
  storySpeakerName,
  storyTabColour,
} from "./dialoguePortraits.ts";
import { DIALOGUE_TEXT_STYLE, setDialogueText } from "./dialogueText.ts";
import { kitUnits } from "./layout/core/index.ts";
import {
  CARD_CONTENT,
  CARD_SLICE,
  font,
  FRAME_LINE,
  SPACING,
  STACK_BUTTON_GAP,
  STORY_PANEL,
  storyChoiceWidth,
  TEXT_TOKENS,
  TYPE,
  units,
} from "./layout/index.ts";
import { readViewUnit, VIEW_SCALE_EVENT } from "./layoutDom/index.ts";
import { fitModalTitle } from "./modalTitle.ts";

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
/* The panel's body fills the card under any title: the Kit hosted dialogue panel, its text column
   beside the choices over the paging row, STORY_PANEL.columnGap across and STACK_BUTTON_GAP down,
   or Station Talk's paging row on its own under the panel, SPACING.gap below it. */
.ada-controls .ada-dialogue-body{
  flex:1 1 auto;
  min-width:0;
  min-height:0;
  position:relative;
  display:flex;
  flex-direction:column;
  row-gap:${units(SPACING.gap)}
}
.ada-controls .ada-dialogue-body > .ui-dialogue-panel{
  flex:1 1 auto;
  min-width:0;
  min-height:0;
  row-gap:${units(STACK_BUTTON_GAP)}
}
/* Without Previous or Next the panel leaves no gap for its empty paging row. */
.ada-controls .ada-dialogue-body > .ui-dialogue-panel:has(> .ada-dialogue-controls[hidden]){
  row-gap:0
}
/* A paging label wider than its row wraps at the row's width, which the Kit reads as the face's
   measured size, so the faces stack at the row's width. */
.ada-controls .ada-dialogue-controls > .ui-action{
  max-width:${kitUnits("--ada-dialogue-paging-room")}
}
/* Station Talk's paging row: across the panel on a linear page, under the choice column beside a
   fork's choices. */
.ada-controls .ada-dialogue-paging-row{
  flex:none;
  margin-inline-start:${kitUnits("--ada-dialogue-paging-start")}
}
.ada-controls .ada-dialogue-paging-row[hidden]{
  display:none
}
/* A 1 rule in the card rim runs the body's full height in the middle of the gap after the text
   column. */
.ada-controls .ada-dialogue-body:not([data-ada-rule=none])::before{
  content:"";
  position:absolute;
  top:0;
  bottom:0;
  left:${kitUnits("--ada-dialogue-rule")};
  width:${units(STORY_PANEL.rule.width)};
  background:${STORY_PANEL.rule.colour}
}
/* A dialog's own panel: its title is the Kit modal title, centred across the card on the
   heading's line boxes, CARD_CONTENT.padding below the card's top and above the panel. A story
   chapter heading stays left-aligned at the top of the text column. */
.ada-controls .ada-dialogue-frame > .ada-dialogue-panel{
  flex-direction:column
}
.ada-controls .ada-dialogue-frame > .ada-dialogue-panel > .ada-story-heading{
  flex:none;
  margin:0 0 ${units(CARD_CONTENT.padding)};
  text-align:center
}
.ada-controls .ada-dialogue-frame > .ada-dialogue-panel > .ada-story-heading.ada-activity-heading:not([hidden]){
  justify-content:center
}
.ada-controls :is(.ada-dialogue-frame .ada-dialogue-panel,.ada-station-talk) .ada-story-copy > .ada-story-frame{
  margin-bottom:0
}
.ada-controls .ada-dialogue-body .ada-dialogue-controls[hidden],
.ada-controls .ada-dialogue-body .ada-story-choices[hidden]{
  display:none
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
 * How wide the choice column is: its share of the panel (storyChoiceWidth), in whole units, or as
 * wide as its actions. A column sized to its actions is Station Talk's: Previous and Next on a row
 * under the panel, across it on a linear page (Next under the text) and under the choice column
 * beside a fork's choices.
 */
export type DialogueColumn = "share" | "actions";

/** A page's Previous or Next: its label and what it does on this page. */
export interface DialoguePageAction {
  readonly label: string;
  readonly activate: () => void;
  /** Whether the button may act now, besides being shown. Default always. */
  readonly current?: (button: HTMLButtonElement) => boolean;
}

/**
 * One stable Previous and one stable Next for a dialogue's pages. show() gives each page's label
 * and a new action identity, which the button's getAction returns while the page shows; a page
 * without one hides the button.
 */
export function createDialoguePaging(
  options: { readonly appearance: ButtonAppearance; readonly next: "primary" | "secondary" },
  root: HTMLElement,
) {
  const actions = adaActions(root);
  const pageActions: Record<"next" | "previous", DialoguePageAction | undefined> = {
    next: undefined,
    previous: undefined,
  };
  const make = (edge: "next" | "previous") => {
    // The current page's action, a new identity on each page.
    let action: { readonly activate: () => void } | null = null;
    const view = actions.button({
      appearance: options.appearance,
      // The shared label until a page gives its own.
      content: { kind: "text", label: CONTENT.labels[edge] ?? "" },
      getAction: (button) => {
        const page = pageActions[edge];
        return page && (page.current?.(button) ?? true) ? action : null;
      },
      getState: () => ({ availability: { kind: "available" } }),
    });
    const button = view.element;
    const primary = edge === "next" && options.next === "primary";
    button.classList.add("ada-story-button");
    button.classList.toggle("ada-primary", primary);
    setButtonRole(primary ? "primary" : "secondary", button);
    button.hidden = true;
    return {
      button,
      dispose: () => view.dispose(),
      show(page: DialoguePageAction | undefined): void {
        pageActions[edge] = page;
        action = page ? { activate: page.activate } : null;
        if (page) {
          view.setContent({ kind: "text", label: page.label });
        }
        button.hidden = !page;
      },
    };
  };
  const previous = make("previous");
  const next = make("next");
  return {
    dispose(): void {
      previous.dispose();
      next.dispose();
    },
    next: next.button,
    previous: previous.button,
    /** Shows the page's Previous and Next; the panel's fit places them. */
    show(page: {
      readonly next?: DialoguePageAction | undefined;
      readonly previous?: DialoguePageAction | undefined;
    }): void {
      previous.show(page.previous);
      next.show(page.next);
    },
  };
}

export type DialoguePaging = ReturnType<typeof createDialoguePaging>;

/**
 * Earth and space dialogues share Ada's skin on the Kit hosted dialogue panel
 * (createHostedDialoguePanel): the speaker's frame, name tab and words in the text column beside
 * the choices over the paging row, the story panel's rule between them. Without a close X the
 * panel is hosted in another card, which owns it: append `card` there, and the title heads the
 * text column. The caller's stable Previous and Next each keep one face; their hidden state hides
 * the face.
 */
export function createDialoguePanel(options: {
  readonly close?: HTMLButtonElement;
  /** The choice column's width. Default "share". */
  readonly column?: DialogueColumn;
  readonly paging: { readonly next: HTMLButtonElement; readonly previous: HTMLButtonElement };
  /** Whether the panel shows now, besides being connected. Default always. */
  readonly shown?: () => boolean;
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
  const title = document.createElement("h2");
  title.className = "ada-story-heading";
  title.hidden = true;
  const body = document.createElement("div");
  body.className = "ada-dialogue-body";
  const previous = createFooterFace(options.paging.previous);
  const next = createFooterFace(options.paging.next);
  previous.dataset.dialogueEdge = "start";
  next.dataset.dialogueEdge = "end";
  const { close, skip } = options;
  const actionsColumn = options.column === "actions";
  const shown = () => card.isConnected && (options.shown?.() ?? true);
  card.append(...(close ? [title] : []), body);
  const pagingRow = actionsColumn ? document.createElement("div") : undefined;
  const view = createHostedDialoguePanel(
    { next, previous, ...(pagingRow ? { pagingHost: pagingRow } : {}) },
    body,
  );
  if (pagingRow) {
    pagingRow.className = "ada-dialogue-paging-row";
    body.append(pagingRow);
  }
  const { choices, lead: copy, portrait, speaker, words } = view;
  copy.classList.add("ada-story-copy", "ada-story-text");
  if (!close) {
    copy.insertBefore(title, portrait);
  }
  portrait.classList.add("ada-story-frame");
  const face = document.createElement("span");
  face.className = "ada-story-portrait";
  portrait.append(face);
  speaker.classList.add("ada-story-tab");
  words.classList.add("ada-story-paragraph");
  choices.classList.add("ada-story-choices");
  const controls = view.paging.element;
  controls.classList.add("ada-action-footer", "ada-dialogue-controls");
  controls.dataset.inkTop = "0";
  // Every speaker's portrait but Ada's sits at the text column's end.
  view.setSide("end");
  frame.append(card, ...(skip ? [skip] : []), ...(close ? [close] : []));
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
        shown: () => shown() && !choices.hidden,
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
  // The column's width in whole units: its share, or as wide as its widest choice and its paging
  // row side by side.
  const columnWidth = (width: number): number => {
    if (!actionsColumn) {
      // Rounded, as the browser rounds the fractional share the column is drawn at.
      return Math.round(storyChoiceWidth(width));
    }
    const widths = (group: ActionGroupView, faces: readonly HTMLElement[]) =>
      group.measure(faces.filter((element) => !element.hidden)).map((size) => size.width);
    const choiceFaces = choiceButtons.map((button) => button.parentElement!);
    const paging = widths(view.paging, [previous, next]);
    const pagingWidth =
      paging.reduce((sum, length) => sum + length, 0) +
      Math.max(0, paging.length - 1) * ACTION_GAPS.standard.row;
    return Math.max(1, pagingWidth, ...widths(choiceGroup, choiceFaces));
  };
  let disposed = false;
  const fit = (): void => {
    if (disposed || !shown()) {
      return;
    }
    for (const button of choiceButtons) {
      button.parentElement!.hidden = button.hidden;
    }
    previous.hidden = options.paging.previous.hidden;
    next.hidden = options.paging.next.hidden;
    controls.hidden = previous.hidden && next.hidden;
    if (pagingRow) {
      pagingRow.hidden = controls.hidden;
    }
    choices.hidden = !choiceButtons.some((button) => !button.hidden);
    if (close) {
      fitModalTitle(title);
    }
    const unit = readViewUnit(card);
    const width = Math.floor(layoutBorderBoxSize(view.element).width / unit + 1e-3);
    // Station Talk's linear page gives the text the panel's width, its paging row under it.
    const linear = actionsColumn && choices.hidden;
    const gap = linear ? 0 : STORY_PANEL.columnGap;
    const column = linear ? 0 : Math.min(columnWidth(width), width - gap - 1);
    const lead = width - gap - column;
    // The Kit refuses a paging row narrower than a shown face, as on a panel not yet at its
    // size; the panel lays out again once its body resizes.
    const row = pagingRow ? (linear ? width : column) : column;
    controls.style.setProperty("--ada-dialogue-paging-room", String(Math.max(1, row)));
    const faces = [previous, next].filter((element) => !element.hidden);
    const widest = Math.max(0, ...view.paging.measure(faces).map((size) => size.width));
    if (width >= 1 && (linear || column >= 1) && row >= widest) {
      view.layout({ gap, lead, width, ...(pagingRow ? { paging: row } : {}) });
    }
    body.style.setProperty(
      "--ada-dialogue-rule",
      String(lead + (gap - STORY_PANEL.rule.width) / 2),
    );
    pagingRow?.style.setProperty("--ada-dialogue-paging-start", String(linear ? 0 : lead + gap));
    // A column sized to its actions draws the rule only beside choices.
    if (linear) {
      body.dataset.adaRule = "none";
    } else {
      delete body.dataset.adaRule;
    }
    // Choices past the column's height scroll in their region, which reserves the scroll track:
    // the stack refits in the room the reserve leaves.
    choices.classList.remove("ada-story-scrolls");
    choiceStack.fit();
    if (choices.scrollHeight > choices.clientHeight + 1) {
      choices.classList.add("ada-story-scrolls");
      choiceStack.fit();
    }
    // The text column scrolls on its own, focusable while it does.
    copy.classList.remove("ada-story-scrolls");
    const scrolls = copy.scrollHeight > copy.clientHeight + 1;
    copy.classList.toggle("ada-story-scrolls", scrolls);
    if (scrolls) {
      copy.tabIndex = 0;
    } else {
      copy.removeAttribute("tabindex");
    }
  };
  const window = frame.ownerDocument.defaultView;
  window?.addEventListener(VIEW_SCALE_EVENT, fit);
  void frame.ownerDocument.fonts?.ready.then(fit);
  const resized = window?.ResizeObserver ? new window.ResizeObserver(() => fit()) : undefined;
  resized?.observe(body);
  return {
    body,
    card,
    choices,
    close,
    controls,
    copy,
    dispose(): void {
      disposed = true;
      selectPortraitCrop(face, undefined);
      window?.removeEventListener(VIEW_SCALE_EVENT, fit);
      resized?.disconnect();
      choiceStack.dispose();
      view.dispose();
    },
    face,
    fit,
    frame,
    /** The Kit panel element, the body's first child. */
    panel: view.element,
    portrait,
    /** Replaces the choices, each on its own face of the choice stack; fit places them. */
    setChoices(buttons: readonly HTMLButtonElement[]): void {
      choiceButtons = buttons;
      choiceStack.element.replaceChildren(...buttons.map(createFooterFace));
    },
    /** Puts the portrait on the speaker's side of the text column: Ada's left, others' right. */
    setSide(side: "left" | "right"): void {
      view.setSide(side === "left" ? "start" : "end");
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
      view.setSide(resolved?.side === "left" ? "start" : "end");
      const sheet = resolved ? STORY_PORTRAITS[resolved.speaker] : undefined;
      selectPortraitCrop(face, sheet);
      if (resolved && sheet) {
        face.dataset.speaker = resolved.speaker;
        face.style.background = portraitBackground(
          sheet,
          STORY_PANEL.portrait.image,
          storyPortraitFrame(true, resolved, 0),
        );
      }
    },
    speaker,
    title,
    words,
  };
}
