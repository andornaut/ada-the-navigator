import type { EdgeBox } from "@andornaut/game-kit/runtime/rect";
import {
  edgeOffsets,
  hudRect,
  logicalView,
  playView,
  safeInsets,
  viewScale,
} from "@andornaut/game-kit/runtime/view/playView";

import { SCREEN } from "../../../data/screen.ts";
import { WHOLE_PX_EDGES } from "./controls.ts";
import { HUD_SIDES, type HudSide, VIEW_PROPERTIES } from "./css.ts";
import { HUD_AREA, PLAY_AREA, type Size } from "./playView.ts";

// The view-scale bridge: gives the DOM UI the canvas's scale s, as --ada-unit on the play area,
// with the edge offsets and whole-pixel nine-slice edges, so DOM layout reads and writes logical
// px only. The play area is not transform-scaled: text stays crisp and hit testing native.

// Dispatched on window after the play area's view properties change, so fitted cards refit.
export const VIEW_SCALE_EVENT = "ada-view-scale";

const SIDES: readonly (keyof EdgeBox)[] = ["top", "right", "bottom", "left"];

// What the DOM UI lays out against: s, the logical view, the edge offsets of the frame's safe-area
// insets (Game Kit edgeOffsets: left and right both the larger side inset) in CSS px and in
// logical px, and each nine-slice edge in whole CSS px.
export interface PlayLayout {
  readonly cssInsets: EdgeBox;
  readonly insets: EdgeBox;
  readonly s: number;
  readonly slices: Readonly<Record<number, number>>;
  readonly view: Size;
}

// The play layout of the canvas's whole CSS display size with the frame's CSS px safe-area
// insets: the canvas covers the insets, and only HUD and edge controls keep clear of them.
export function playLayout(cssInsets: EdgeBox, cssSize: Size): PlayLayout {
  const s = viewScale(SCREEN, cssSize);
  const edges = edgeOffsets(cssInsets);
  return {
    cssInsets: edges,
    insets: safeInsets(s, edges),
    s,
    slices: Object.fromEntries(
      WHOLE_PX_EDGES.map((edge) => [edge, Math.max(1, Math.round(edge * s))]),
    ),
    view: logicalView(SCREEN, cssSize),
  };
}

// The custom properties that carry layout, by name.
export function viewProperties(layout: PlayLayout): readonly (readonly [string, string])[] {
  const hud = hudRect(HUD_AREA, layout.insets, layout.view);
  const hudEdges: Readonly<Record<HudSide, number>> = {
    bottom: layout.view.height - hud.y - hud.height,
    left: hud.x,
    right: layout.view.width - hud.x - hud.width,
    top: hud.y,
  };
  const area = playView(PLAY_AREA, layout.insets, layout.view);
  const areaBottom = Math.max(0, layout.view.height - area.y - area.height);
  return [
    [VIEW_PROPERTIES.unit, String(layout.s)],
    ...HUD_SIDES.map(
      (side) => [VIEW_PROPERTIES.hud(side), `${hudEdges[side] * layout.s}px`] as const,
    ),
    ...SIDES.map((side) => [VIEW_PROPERTIES.safe(side), `${layout.cssInsets[side]}px`] as const),
    ...WHOLE_PX_EDGES.map(
      (edge) => [VIEW_PROPERTIES.slice(edge), `${layout.slices[edge]}px`] as const,
    ),
    [VIEW_PROPERTIES.areaBottom, `${areaBottom * layout.s}px`],
    [VIEW_PROPERTIES.areaLeft, `${area.x * layout.s}px`],
    [VIEW_PROPERTIES.areaTop, `${area.y * layout.s}px`],
  ];
}
