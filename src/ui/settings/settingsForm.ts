import {
  FORM_ROW_ICON_TEXT_GAP,
  FORM_ROW_SPACING,
  type FormRowLayout,
} from "@andornaut/game-kit/runtime/ui/formRow";
import { renderScale } from "@andornaut/game-kit/runtime/view/renderScale";
import type { FormRowView } from "@andornaut/game-kit/runtime/web/ui/dom/formRow";
import { layoutBorderBoxSize } from "@andornaut/game-kit/runtime/web/ui/dom/layoutSize";

import { lineInkTop, pixels, SPACING, UI_FONT_FACE } from "../layout/index.ts";
import { CONTROL_ROW, frameGridOrigin, measureFrame } from "../layoutDom/index.ts";

interface SettingsFormRow {
  readonly iconInset: number;
  readonly kit: FormRowView;
  readonly sprite: HTMLElement;
}

interface RowInk {
  readonly top: number;
  readonly bottom: number;
  readonly height: number;
}

export function settingsFormLayout(valueWidth: number): FormRowLayout {
  return {
    columnGap: CONTROL_ROW.gap,
    height: CONTROL_ROW.height,
    icon: { size: CONTROL_ROW.icon, slot: CONTROL_ROW.icon },
    iconTextGap: FORM_ROW_ICON_TEXT_GAP,
    padding: { bottom: SPACING.rowGap, left: 0, right: 0, top: SPACING.rowGap },
    spacing: FORM_ROW_SPACING,
    switch: CONTROL_ROW.switch,
    value: { track: valueWidth },
  };
}

/** Only wrapped text needs ranges. Find the first and last rendered lines without reading each glyph. */
function edgeLines(element: HTMLElement, lineHeight: number): readonly [string, string] {
  const text = element.textContent ?? "";
  const node = element.firstChild;
  if (
    !node ||
    layoutBorderBoxSize(element).height <= lineHeight + 0.5 ||
    node.nodeType !== Node.TEXT_NODE
  ) {
    return [text, text];
  }
  const range = element.ownerDocument.createRange();
  const oneLineEnd = (fromEnd: boolean): number => {
    let low = 1;
    let high = text.length;
    while (low < high) {
      const length = Math.ceil((low + high) / 2);
      range.setStart(node, fromEnd ? text.length - length : 0);
      range.setEnd(node, fromEnd ? text.length : length);
      if (range.getClientRects().length === 1) {
        low = length;
      } else {
        high = length - 1;
      }
    }
    return low;
  };
  return [text.slice(0, oneLineEnd(false)).trimEnd(), text.slice(-oneLineEnd(true)).trimStart()];
}

function textInsets(measure: CanvasRenderingContext2D, element: HTMLElement) {
  const style = getComputedStyle(element);
  const lineHeight = parseFloat(style.lineHeight);
  const size = parseFloat(style.fontSize);
  const [first, last] = edgeLines(element, lineHeight);
  measure.font = style.font;
  const metrics = {
    ascent: UI_FONT_FACE.ascent * size,
    descent: UI_FONT_FACE.descent * size,
    lineHeight,
  };
  const baseline = lineInkTop({ ...metrics, inkAscent: 0 });
  return {
    after: lineHeight - baseline - measure.measureText(last).actualBoundingBoxDescent,
    before: baseline - measure.measureText(first).actualBoundingBoxAscent,
  };
}

export function measureSettingsInk(
  measure: CanvasRenderingContext2D,
  unit: number,
  { iconInset, kit, sprite }: SettingsFormRow,
): RowInk {
  const { element, label, note, state } = kit;
  const labelInk = textInsets(measure, label);
  const noteInk = note.hidden ? undefined : textInsets(measure, note);
  const stateInk = textInsets(measure, state);
  const pairSpacing = {
    controlStateInsetPx: stateInk.before,
    ...(noteInk && { labelNoteInsetPx: labelInk.after + noteInk.before }),
  };
  // The sprite strip fills the height of its switch box. The Kit takes signed optical insets in CSS px.
  kit.setInkSpacing(pairSpacing);
  const row = measureFrame(element);
  const labelBox = row.box(label);
  const stateBox = row.box(state);
  const labelTop = labelBox.y + labelInk.before;
  const origin = frameGridOrigin(element).y;
  const ratio = renderScale(Infinity, window.devicePixelRatio);
  const snappedTop = Math.floor((origin + labelTop) * ratio) / ratio - origin;
  const paddingTop = parseFloat(getComputedStyle(element).paddingTop);
  kit.setInkSpacing({ ...pairSpacing, iconTopPx: snappedTop - paddingTop - iconInset * unit });
  const textEnd = noteInk ? row.box(note) : labelBox;
  return {
    bottom: Math.max(
      textEnd.y + textEnd.height - (noteInk ?? labelInk).after,
      stateBox.y + stateBox.height - stateInk.after,
    ),
    height: row.size.height,
    top: Math.min(snappedTop, row.box(sprite).y, labelTop),
  };
}

/** Keep one visible gap across both columns, reducing it only as much as available room requires. */
export function spaceSettingsRows(
  host: HTMLElement,
  lists: readonly (readonly SettingsFormRow[])[],
  painted: readonly (readonly RowInk[])[],
  columns: 1 | 2,
  room: number,
  unit: number,
): void {
  const preferred = FORM_ROW_SPACING.rowGap * unit;
  if (!painted.length) {
    host.style.setProperty("--settings-column-stack-gap", pixels(preferred));
    return;
  }
  const stacks = columns === 1 ? [painted.flat()] : painted;
  const hitsBetween = (size: number, upper: RowInk, lower: RowInk) =>
    Math.max(0, size - (upper.height - upper.bottom + lower.top));
  const fits = (gap: number) =>
    stacks.every(
      (stack) =>
        stack.reduce(
          (height, row, index) =>
            height + row.height + (index ? hitsBetween(gap, stack[index - 1]!, row) : 0),
          0,
        ) <=
        room + 0.01,
    );
  let gap = preferred;
  if (!fits(gap)) {
    // Whole CSS pixels are a stable step for the fallback. A physically non-fitting form scrolls.
    let low = 0;
    let high = Math.floor(preferred);
    while (low < high) {
      const middle = Math.ceil((low + high) / 2);
      if (fits(middle)) {
        low = middle;
      } else {
        high = middle - 1;
      }
    }
    gap = low;
  }
  lists.forEach((list, column) => {
    list.forEach(({ kit }, index) => {
      kit.element.style.setProperty(
        "margin-block-start",
        pixels(
          index
            ? hitsBetween(gap, painted[column]![index - 1]!, painted[column]![index]!) - preferred
            : 0,
        ),
      );
    });
  });
  const leadingLast = painted[0]?.at(-1);
  const trailingFirst = painted[1]?.[0];
  if (leadingLast && trailingFirst) {
    host.style.setProperty(
      "--settings-column-stack-gap",
      pixels(hitsBetween(gap, leadingLast, trailingFirst)),
    );
  }
}
