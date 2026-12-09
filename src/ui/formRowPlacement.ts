import {
  fitFormRowGap,
  FORM_ROW_MIN_TARGET_CSS_PX,
  FORM_ROW_SPACING,
  type FormRowLayout,
} from "@andornaut/game-kit/runtime/ui/formRow";
import { renderScale } from "@andornaut/game-kit/runtime/view/renderScale";
import type { FormRowsView, FormRowView } from "@andornaut/game-kit/runtime/web/ui/dom/formRow";
import {
  type FormRowInkContext,
  type FormRowPaint,
  measureFormRowPaint,
} from "@andornaut/game-kit/runtime/web/ui/dom/formRowInk";
import { layoutBorderBoxSize } from "@andornaut/game-kit/runtime/web/ui/dom/layoutSize";
import { readFrameAxes } from "@andornaut/game-kit/runtime/web/view/dom/frameAxes";

import { lineInkTop, UI_FONT_FACE } from "./layout/index.ts";
import { frameBoxIn, frameGridOrigin } from "./layoutDom/index.ts";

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

/**
 * Sets the row's ink spacing from the Kit's paint measure (measureFormRowPaint) and returns its
 * paint measured again with that spacing. A switch row also puts its icon's ink top on the label's
 * first ink line, snapped to a device pixel, which the Kit's measure leaves to the game.
 */
function measurePaint(
  context: FormRowInkContext,
  { kit, switch: control }: PlacedFormRow,
): FormRowPaint {
  const { ink } = measureFormRowPaint(context, kit);
  if (!control) {
    kit.setInkSpacing(ink);
    return measureFormRowPaint(context, kit);
  }
  const { element, label } = kit;
  const style = getComputedStyle(label);
  const size = parseFloat(style.fontSize);
  const baseline = lineInkTop({
    ascent: UI_FONT_FACE.ascent * size,
    descent: UI_FONT_FACE.descent * size,
    inkAscent: 0,
    lineHeight: parseFloat(style.lineHeight),
  });
  context.measure.font = style.font;
  const above =
    baseline - context.measure.measureText(label.textContent ?? "").actualBoundingBoxAscent;
  const labelTop = frameBoxIn(readFrameAxes(element.ownerDocument), element, label).y + above;
  // The Kit takes signed optical insets in CSS px.
  const origin = frameGridOrigin(element).y;
  const ratio = renderScale(Infinity, window.devicePixelRatio);
  const snappedTop = Math.floor((origin + labelTop) * ratio) / ratio - origin;
  const paddingTop = parseFloat(getComputedStyle(element).paddingTop);
  kit.setInkSpacing({
    ...ink,
    iconTopPx: snappedTop - paddingTop - control.iconInset * context.unit,
  });
  return measureFormRowPaint(context, kit);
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
  const paintContext: FormRowInkContext = { fontFace: UI_FONT_FACE, measure, unit };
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
      measurePaint(paintContext, row);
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
      const { painted } = measurePaint(paintContext, row);
      return { ...sized[column]![index]!, painted };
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
