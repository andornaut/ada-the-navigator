import {
  FORM_ROW_ICON_TEXT_GAP,
  FORM_ROW_MIN_TARGET_CSS_PX,
  FORM_ROW_SPACING,
  type FormRowLayout,
} from "@andornaut/game-kit/runtime/ui/formRow";
import { renderScale } from "@andornaut/game-kit/runtime/view/renderScale";
import type { FormRowsView, FormRowView } from "@andornaut/game-kit/runtime/web/ui/dom/formRow";
import { layoutBorderBoxSize } from "@andornaut/game-kit/runtime/web/ui/dom/layoutSize";

import { lineInkTop, SPACING, UI_FONT_FACE } from "../layout/index.ts";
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

function measureSettingsInk(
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

/** One Kit list and its rows, in reading order. */
export interface SettingsFormList {
  readonly list: FormRowsView;
  readonly rows: readonly SettingsFormRow[];
}

/** A row's natural height in whole units: its padding and tallest part, at least the target. */
function naturalHeight(unit: number, layout: FormRowLayout, { kit }: SettingsFormRow): number {
  const { element } = kit;
  const style = getComputedStyle(element);
  const icon = element.querySelector<HTMLElement>(".ui-form-row-icon");
  const iconExtent = icon
    ? layoutBorderBoxSize(icon).height + parseFloat(getComputedStyle(icon).marginTop)
    : 0;
  const content = Math.max(
    layoutBorderBoxSize(kit.label.parentElement!).height,
    layoutBorderBoxSize(kit.value).height,
    iconExtent,
  );
  const padding = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom);
  return Math.ceil(
    Math.max(FORM_ROW_MIN_TARGET_CSS_PX / unit, layout.height, (padding + content) / unit) - 1e-6,
  );
}

/**
 * Places each Kit list at its width with one visible gap between painted rows, the preferred gap
 * or the largest whole gap that fits every stack in room CSS px. Rows never overlap: where the
 * clear space around two rows' paint exceeds the gap, that space is their gap. Returns the gap in
 * CSS px between the lists when one column holds both.
 */
export function placeSettingsRows(
  context: {
    readonly columns: 1 | 2;
    readonly layout: FormRowLayout;
    readonly measure: CanvasRenderingContext2D;
    readonly room: number;
    readonly unit: number;
  },
  lists: readonly SettingsFormList[],
): number | undefined {
  const { columns, layout, measure, room, unit } = context;
  const project = {
    x: (edge: number) => Math.round(edge * unit),
    y: (edge: number) => Math.round(edge * unit),
  };
  const contexts = lists.map(({ list }) => ({
    project,
    width: Math.floor(layoutBorderBoxSize(list.element).width / unit + 1e-6),
  }));
  if (contexts.some(({ width }) => width <= 0)) {
    // An unrendered list keeps its last placement; the next fit places it.
    lists.forEach(({ list }) => list.setLayout(layout));
    return undefined;
  }
  // The columns at this width first, so labels wrap as they will be placed.
  lists.forEach(({ list, rows }, index) => {
    list.place(
      contexts[index]!,
      rows.map(({ kit }) => ({ element: kit.element })),
    );
    list.setLayout(layout);
    for (const row of rows) {
      measureSettingsInk(measure, unit, row);
    }
  });
  const sized = lists.map(({ rows }) =>
    rows.map((row) => ({
      element: row.kit.element,
      height: naturalHeight(unit, layout, row),
      valueHeight: layoutBorderBoxSize(row.kit.value).height / unit,
    })),
  );
  lists.forEach(({ list }, index) => list.place(contexts[index]!, sized[index]!));
  const painted = lists.map(({ rows }, column) =>
    rows.map((row, index) => {
      const { height } = sized[column]![index]!;
      const ink = measureSettingsInk(measure, unit, row);
      const top = Math.min(height - 1, Math.max(0, Math.floor(ink.top / unit + 1e-6)));
      return {
        bottom: Math.min(height, Math.max(top + 1, Math.ceil(ink.bottom / unit - 1e-6))),
        top,
      };
    }),
  );
  // The clear space between each row's paint and the next row's, across their hit boxes.
  const clearAbove = (column: number, index: number, previous: [number, number]) =>
    sized[previous[0]]![previous[1]]!.height -
    painted[previous[0]]![previous[1]]!.bottom +
    painted[column]![index]!.top;
  const positions = lists.map(({ rows }, column) =>
    rows.map((_, index) => [column, index] as [number, number]),
  );
  const stacks = columns === 1 ? [positions.flat()] : positions;
  const stackHeight = (gap: number, stack: readonly [number, number][]) =>
    stack.reduce(
      (height, [column, index], at) =>
        height +
        sized[column]![index]!.height +
        (at ? Math.max(0, gap - clearAbove(column, index, stack[at - 1]!)) : 0),
      0,
    );
  const fits = (gap: number) =>
    stacks.every((stack) => stackHeight(gap, stack) * unit <= room + 0.01);
  let gap: number = FORM_ROW_SPACING.rowGap;
  if (!fits(gap)) {
    // A physically non-fitting form scrolls at no gap.
    let low = 0;
    let high = gap;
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
  lists.forEach(({ list }, column) => {
    list.setLayout({ ...layout, spacing: { ...FORM_ROW_SPACING, rowGap: gap } });
    list.place(
      contexts[column]!,
      sized[column]!.map((entry, index) => ({
        ...entry,
        ...(index ? { gap: Math.max(gap, clearAbove(column, index, [column, index - 1])) } : {}),
        painted: painted[column]![index]!,
      })),
    );
  });
  const leadingLast = positions[0]?.at(-1);
  const trailingFirst = positions[1]?.[0];
  return leadingLast && trailingFirst
    ? Math.max(0, gap - clearAbove(trailingFirst[0], trailingFirst[1], leadingLast)) * unit
    : undefined;
}
