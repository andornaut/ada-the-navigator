import {
  fitFormRowGap,
  FORM_ROW_MIN_TARGET_CSS_PX,
  FORM_ROW_SPACING,
  type FormRowLayout,
} from "@andornaut/game-kit/runtime/ui/formRow";
import { renderScale } from "@andornaut/game-kit/runtime/view/renderScale";
import type { FormRowsView, FormRowView } from "@andornaut/game-kit/runtime/web/ui/dom/formRow";
import { layoutBorderBoxSize } from "@andornaut/game-kit/runtime/web/ui/dom/layoutSize";

import { lineInkTop, UI_FONT_FACE } from "./layout/index.ts";
import { frameGridOrigin, measureFrame } from "./layoutDom/index.ts";

/** A Kit form row to place. A switch row names its sprite strip and its icon's inset in units. */
export interface PlacedFormRow {
  readonly kit: FormRowView;
  readonly switch?: { readonly iconInset: number; readonly sprite: HTMLElement };
}

/** One Kit list, its layout and its rows, in reading order. */
export interface PlacedFormList {
  readonly layout: FormRowLayout;
  readonly list: FormRowsView;
  readonly rows: readonly PlacedFormRow[];
}

interface RowInk {
  readonly top: number;
  readonly bottom: number;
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

/**
 * Sets the row's optical pair insets and returns its painted ink in CSS px from the row's top: the
 * label and note ink, the state word's ink, and the switch sprite or the icon.
 */
function measureInk(
  measure: CanvasRenderingContext2D,
  unit: number,
  { kit, switch: control }: PlacedFormRow,
): RowInk {
  const { element, label, note, state } = kit;
  const labelInk = textInsets(measure, label);
  const noteInk = note.hidden ? undefined : textInsets(measure, note);
  const stateInk = state.hidden || !state.textContent ? undefined : textInsets(measure, state);
  const pairSpacing = {
    ...(control && stateInk && { controlStateInsetPx: stateInk.before }),
    ...(noteInk && { labelNoteInsetPx: labelInk.after + noteInk.before }),
  };
  kit.setInkSpacing(pairSpacing);
  const row = measureFrame(element);
  const labelBox = row.box(label);
  const labelTop = labelBox.y + labelInk.before;
  const textEnd = noteInk ? row.box(note) : labelBox;
  const bottoms = [textEnd.y + textEnd.height - (noteInk ?? labelInk).after];
  const tops = [labelTop];
  if (stateInk) {
    const stateBox = row.box(state);
    bottoms.push(stateBox.y + stateBox.height - stateInk.after);
    if (!control) {
      tops.push(stateBox.y + stateInk.before);
    }
  }
  if (control) {
    // The sprite strip fills the height of its switch box. The Kit takes signed optical insets in
    // CSS px.
    const origin = frameGridOrigin(element).y;
    const ratio = renderScale(Infinity, window.devicePixelRatio);
    const snappedTop = Math.floor((origin + labelTop) * ratio) / ratio - origin;
    const paddingTop = parseFloat(getComputedStyle(element).paddingTop);
    kit.setInkSpacing({
      ...pairSpacing,
      iconTopPx: snappedTop - paddingTop - control.iconInset * unit,
    });
    tops.push(snappedTop, row.box(control.sprite).y);
  } else {
    const icon = element.querySelector(".ui-form-row-icon > *");
    if (icon) {
      const iconBox = row.box(icon);
      tops.push(iconBox.y);
      bottoms.push(iconBox.y + iconBox.height);
    }
  }
  return { bottom: Math.max(...bottoms), top: Math.min(...tops) };
}

/** A row's natural height in whole units: its padding and tallest part, at least the target. */
function naturalHeight(unit: number, layout: FormRowLayout, { kit }: PlacedFormRow): number {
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
 * Places each Kit list at its width with one uniform visible gap between painted rows
 * (fitFormRowGap): the preferred gap, or the largest whole gap that fits every stack in room CSS
 * px, never below the gap that keeps adjacent rows' hit boxes disjoint. A stacked form is one
 * stack of every list; otherwise each list is its own stack. Returns the CSS px between the first
 * two lists' boxes when stacked.
 */
export function placeFormRows(
  context: {
    readonly measure: CanvasRenderingContext2D;
    readonly room: number;
    readonly stacked: boolean;
    readonly unit: number;
  },
  lists: readonly PlacedFormList[],
): number | undefined {
  const { measure, room, stacked, unit } = context;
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
    lists.forEach(({ layout, list }) => list.setLayout(layout));
    return undefined;
  }
  // The columns at this width first, so labels wrap as they will be placed.
  lists.forEach(({ layout, list, rows }, index) => {
    // The layout first: a list made without a value track takes this one's.
    list.setLayout(layout);
    list.place(
      contexts[index]!,
      rows.map(({ kit }) => ({ element: kit.element })),
    );
    for (const row of rows) {
      measureInk(measure, unit, row);
    }
  });
  const sized = lists.map(({ layout, rows }) =>
    rows.map((row) => ({
      element: row.kit.element,
      height: naturalHeight(unit, layout, row),
      valueHeight: layoutBorderBoxSize(row.kit.value).height / unit,
    })),
  );
  lists.forEach(({ list }, index) => list.place(contexts[index]!, sized[index]!));
  const placed = lists.map(({ rows }, column) =>
    rows.map((row, index) => {
      const entry = sized[column]![index]!;
      const ink = measureInk(measure, unit, row);
      const top = Math.min(entry.height - 1, Math.max(0, Math.floor(ink.top / unit + 1e-6)));
      const bottom = Math.min(entry.height, Math.max(top + 1, Math.ceil(ink.bottom / unit - 1e-6)));
      return { ...entry, painted: { bottom, top } };
    }),
  );
  const gap = fitFormRowGap(
    { room: Number.isFinite(room) ? Math.max(0, room + 0.01) / unit : Number.MAX_SAFE_INTEGER },
    stacked ? [placed.flat()] : placed,
  );
  lists.forEach(({ layout, list }, column) => {
    list.setLayout({ ...layout, spacing: { ...FORM_ROW_SPACING, rowGap: gap } });
    list.place(contexts[column]!, placed[column]!);
  });
  const leadingLast = placed[0]?.at(-1);
  const trailingFirst = placed[1]?.[0];
  // The gap is at least the clear space between these rows' paint, which the boxes already show.
  return stacked && leadingLast && trailingFirst
    ? (gap - leadingLast.height + leadingLast.painted.bottom - trailingFirst.painted.top) * unit
    : undefined;
}
