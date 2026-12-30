import { capTop } from "@andornaut/game-kit/runtime/text/fontFace";
import { foregroundKeyAction, stepFocus } from "@andornaut/game-kit/runtime/ui/focusKeys";
import { FORM_ROW_ICON_TEXT_GAP } from "@andornaut/game-kit/runtime/ui/formRow";
import type { ActionRoot } from "@andornaut/game-kit/runtime/web/ui/dom/actionRoot";
import { focusTarget } from "@andornaut/game-kit/runtime/web/ui/dom/focusModality";

import { DIFFICULTIES, type Difficulty } from "../../data/difficulty.ts";
import { COLOURS, font, pixels, SPACING, TYPE, UI_FONT_FACE, units } from "../layout/index.ts";
import { CONTROL_ROW } from "../layoutDom/index.ts";
import { SETTING_ICONS, settingsIcon } from "./settingsIcons.ts";

export interface DifficultyLabels {
  readonly label: string;
  readonly names: Readonly<Record<Difficulty, string>>;
  readonly notes: Readonly<Record<Difficulty, string>>;
}

// Art's choice (art/controls.md "Choice"): a track of segments, each 1 inside the track's 1 edge.
const CHOICE = {
  edge: 1,
  height: 30,
  inset: 1,
  radius: 3,
  segment: { height: 26, radius: 2, width: 80 },
} as const;

const ROW = ".ada-controls [data-dialog=settings] .ada-difficulty";

export const DIFFICULTY_ROW_STYLE = `
/* The label over the note, the choice at the right end. The row itself takes no press. It is whole
   CSS px high, as the Kit places the rows below it. */
${ROW}{
  display:grid;
  grid-template-columns:${units(CONTROL_ROW.icon)} minmax(0,1fr) auto;
  grid-template-rows:1fr auto auto 1fr;
  box-sizing:border-box;
  min-height:round(down,${units(CONTROL_ROW.height)},${pixels(1)});
  font:${font(TYPE.body)};
  color:${COLOURS.cream}
}
${ROW} > .ada-icon{
  grid-row:2;
  align-self:start;
  margin-top:calc(${units(capTop(UI_FONT_FACE, TYPE.body))} - var(--setting-icon-ink-top))
}
${ROW} > :is(.ada-difficulty-label,.ada-setting-note){
  grid-column:2;
  margin-inline-start:${units(FORM_ROW_ICON_TEXT_GAP)}
}
${ROW} > .ada-difficulty-label{
  grid-row:2
}
${ROW} > .ada-setting-note{
  grid-row:3
}
${ROW} > .ada-choice{
  position:relative;
  grid-area:1 / 3 / -1;
  align-self:stretch;
  display:grid;
  grid-template-columns:repeat(${DIFFICULTIES.length},${units(CHOICE.segment.width)});
  margin-inline-start:${units(SPACING.gap)};
  padding-inline:${units(CHOICE.edge + CHOICE.inset)}
}
${ROW} > .ada-choice::before{
  content:"";
  position:absolute;
  inset:0;
  height:${units(CHOICE.height)};
  margin-block:auto;
  box-sizing:border-box;
  border:${units(CHOICE.edge)} solid ${COLOURS.ink};
  border-radius:${units(CHOICE.radius)};
  background:${COLOURS.disabledFace}
}
/* One column has no room beside the choice, so the note takes its own line at the row's width. */
.ada-controls .ada-settings-rows[data-columns="1"] > .ada-difficulty > .ada-choice{
  grid-row:2;
  height:${units(CONTROL_ROW.height)}
}
.ada-controls .ada-settings-rows[data-columns="1"] > .ada-difficulty > :is(.ada-icon,.ada-difficulty-label){
  align-self:center;
  margin-top:0
}
.ada-controls .ada-settings-rows[data-columns="1"] > .ada-difficulty > .ada-setting-note{
  grid-column:1 / -1;
  margin-inline-start:0
}
${ROW} .ada-choice-segment{
  position:relative;
  display:grid;
  align-items:center;
  min-width:0;
  height:100%;
  margin:0;
  padding:0;
  border:0;
  background:none;
  color:${COLOURS.cream};
  font:inherit;
  cursor:pointer;
  pointer-events:auto
}
${ROW} .ada-choice-segment > .ui-button-face{
  display:grid;
  place-items:center;
  box-sizing:border-box;
  width:100%;
  height:${units(CHOICE.segment.height)};
  min-height:0;
  padding:0;
  border:0;
  border-radius:${units(CHOICE.segment.radius)};
  background:none;
  color:inherit;
  translate:none
}
${ROW} .ada-choice-segment[aria-checked=true] > .ui-button-face{
  background:${COLOURS.cream};
  color:${COLOURS.ink}
}
${ROW} .ada-choice-segment[data-ui-pressed] > .ui-button-face{
  background:${COLOURS.pressedFace};
  color:${COLOURS.white}
}
@media (forced-colors:active){
  ${ROW} > .ada-choice::before{
    border-color:ButtonText;
    background:Canvas
  }
  ${ROW} .ada-choice-segment{
    color:ButtonText
  }
  ${ROW} .ada-choice-segment:is([aria-checked=true],[data-ui-pressed]) > .ui-button-face{
    forced-color-adjust:none;
    background:SelectedItem;
    color:SelectedItemText
  }
}
`;

/** The step a key takes through the choice, from the arrow keys and their letter aliases. */
function choiceStep(event: KeyboardEvent): "next" | "previous" | undefined {
  if (event.key === "Tab" || event.altKey || event.ctrlKey || event.metaKey) {
    return undefined;
  }
  const action = foregroundKeyAction(event.key, event.shiftKey);
  return action === "next" || action === "previous" ? action : undefined;
}

/**
 * The Difficulty row (art/controls.md "Choice"): a radio group showing every difficulty, with the
 * chosen one's note under the label. A press or an arrow key chooses at once.
 */
export function createDifficultyRow(
  actionRoot: ActionRoot,
  options: {
    readonly current: () => boolean;
    readonly initial: Difficulty;
    readonly labels: DifficultyLabels;
    readonly onChange: (difficulty: Difficulty) => void;
  },
) {
  const { labels } = options;
  let chosen = options.initial;
  const element = document.createElement("div");
  element.className = "ada-difficulty";
  element.dataset.setting = "difficulty";
  element.dataset.cardContents = "row";
  const label = document.createElement("span");
  label.className = "ada-difficulty-label";
  label.id = "ada-difficulty-label";
  label.textContent = labels.label;
  const note = document.createElement("span");
  note.className = "ada-setting-note";
  note.id = "ada-difficulty-note";
  const group = document.createElement("div");
  group.className = "ada-choice";
  group.setAttribute("role", "radiogroup");
  group.setAttribute("aria-labelledby", label.id);
  group.setAttribute("aria-describedby", note.id);
  const refresh = () => {
    note.textContent = labels.notes[chosen];
    for (const { button, difficulty } of segments) {
      const checked = difficulty === chosen;
      button.element.setAttribute("aria-checked", String(checked));
      // Tab reaches the chosen segment alone; the arrow keys reach the others.
      button.element.tabIndex = checked ? 0 : -1;
    }
  };
  const choose = (difficulty: Difficulty) => {
    if (difficulty !== chosen) {
      chosen = difficulty;
      refresh();
      options.onChange(difficulty);
    }
  };
  const segments = DIFFICULTIES.map((difficulty) => {
    const button = actionRoot.button({
      appearance: { className: "ada-choice-segment", face: {}, layout: "caller" },
      content: { kind: "text", label: labels.names[difficulty] },
      getAction: () => (options.current() ? { activate: () => choose(difficulty) } : null),
    });
    button.element.dataset.difficulty = difficulty;
    button.element.setAttribute("role", "radio");
    return { button, difficulty };
  });
  group.append(...segments.map(({ button }) => button.element));
  group.addEventListener("keydown", (event) => {
    const step = choiceStep(event);
    const next = step && stepFocus(DIFFICULTIES, chosen, step);
    if (next === undefined || !options.current()) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    choose(next);
    focusTarget(segments.find(({ difficulty }) => difficulty === next)!.button.element);
  });
  element.append(settingsIcon(SETTING_ICONS.difficulty), label, note, group);
  refresh();
  return {
    dispose() {
      for (const { button } of segments) {
        button.dispose();
      }
    },
    element,
    /** Whether a key steps through the choice, so the card's own focus order leaves it alone. */
    ownsKey: (event: KeyboardEvent) =>
      group.contains(event.target as Node | null) && choiceStep(event) !== undefined,
  };
}
