import type { EdgeBox } from "@andornaut/game-kit/runtime/rect";

import { HUD_EDGE } from "../../../data/layout.ts";
import { SCREEN } from "../../../data/screen.ts";

// CSS for logical sizes. The view-scale bridge (viewScale.ts) sets these custom properties on the
// play area (#app: the canvas, the controls overlay and notices); every DOM UI
// size is a logical value through these helpers, never raw CSS px.
export const VIEW_HOST_ID = "app";

export const COMPACT_VIEWPORT = `(max-width: ${SCREEN.width}px), (max-height: ${SCREEN.height}px)`;
export const EXPANDED_VIEWPORT = `(width > ${SCREEN.width}px) and (height > ${SCREEN.height}px)`;
// A viewport narrower than the play view is tall.
export const NARROW_VIEWPORT = `(width < ${SCREEN.height}px)`;

// The HUD rect's edges the controls anchor to: the top controls to its top and sides, the shield
// pill to its bottom.
export type HudSide = "bottom" | "left" | "right" | "top";
export const HUD_SIDES: readonly HudSide[] = ["top", "right", "bottom", "left"];

export const VIEW_PROPERTIES = {
  // The band below the game area: the view's bottom edge to the game area's (playView.ts).
  areaBottom: "--ada-area-bottom",
  // The game area's left edge in from the view's: playView(...).x.
  areaLeft: "--ada-area-left",
  // The band above the game area: the game area's top edge in from the view's: playView(...).y.
  areaTop: "--ada-area-top",
  // The HUD rect's edges in from the view's matching edges (playView.ts hudRect).
  hud: (side: HudSide) => `--ada-hud-${side}`,
  // The edge offsets (Game Kit view/playView edgeOffsets) in CSS px, for script reads: Game Kit's
  // --ui-edge-offset-* hold the same lengths as unresolved max() expressions.
  safe: (side: keyof EdgeBox) => `--ada-safe-${side}`,
  slice: (edge: number) => `--ada-slice-${edge}`,
  unit: "--ada-unit",
} as const;

const scaled = (value: number) => `var(${VIEW_PROPERTIES.unit}) * ${value}px`;

// A logical length: calc(var(--ada-unit) * N).
export function units(value: number): string {
  // Zero stays a length, so it is valid inside max() and calc().
  return value === 0 ? "0px" : `calc(${scaled(value)})`;
}

// A Game Kit unitless logical length custom property as a length: its value times --ui-unit.
export function kitUnits(property: string): string {
  return `calc(var(${property}) * var(--ui-unit,1) * 1px)`;
}

/** A CSS length already snapped to physical pixels by layout geometry. */
export function pixels(value: number): string {
  return `${value}px`;
}

// Game Kit ui.css's edge offset on side: the safe-area inset HUD and edge controls clear, left and
// right both the larger side inset.
export function edgeOffset(side: keyof EdgeBox): string {
  return `var(--ui-edge-offset-${side})`;
}

// A safe rect's edge on side, for margin m: the view edge moved in by max(m, edge offset).
export function safeEdge(side: keyof EdgeBox, margin: number): string {
  return `max(${edgeOffset(side)}, ${units(margin)})`;
}

// A logical offset in from a safe rect's edge.
export function fromSafeEdge(side: keyof EdgeBox, margin: number, offset: number): string {
  return offset === 0
    ? safeEdge(side, margin)
    : `calc(${safeEdge(side, margin)} + ${scaled(offset)})`;
}

// A logical offset in from the HUD rect's edge on side (playView.ts hudRect); negative reaches
// past it.
export function fromHudEdge(side: HudSide, offset = 0): string {
  const edge = `var(${VIEW_PROPERTIES.hud(side)})`;
  return offset === 0 ? edge : `calc(${edge} + ${scaled(offset)})`;
}

// The HUD rect's centre across, as a left offset in its container.
export function hudCentreX(): string {
  return `calc((${fromHudEdge("left")} + 100% - ${fromHudEdge("right")}) / 2)`;
}

// A logical offset right of the game area's left edge, as a left offset in the view: a part
// placed in play-view px (the start screen's).
export function fromAreaLeft(offset: number): string {
  return offset === 0
    ? `var(${VIEW_PROPERTIES.areaLeft})`
    : `calc(var(${VIEW_PROPERTIES.areaLeft}) + ${scaled(offset)})`;
}

// A logical offset below the game area's top edge, as a top offset in the view: a part placed in
// play-view px.
export function fromAreaTop(offset: number): string {
  return offset === 0
    ? `var(${VIEW_PROPERTIES.areaTop})`
    : `calc(var(${VIEW_PROPERTIES.areaTop}) + ${scaled(offset)})`;
}

// The bottom controls' line (playView.ts controlsBottom) as a bottom offset in the view: offset
// above the view's bottom inside the bottom safe inset, at least areaMargin above the game
// area's bottom.
export function controlsLine(offset: number, areaMargin: number): string {
  return `max(calc(${edgeOffset("bottom")} + ${scaled(offset)}), calc(var(${
    VIEW_PROPERTIES.areaBottom
  }) + ${scaled(areaMargin)}))`;
}

// A type role (tokens.ts TYPE) as the CSS font shorthand, in the UI face.
export function font(role: {
  readonly lineHeight: number;
  readonly size: number;
  readonly weight: number;
}): string {
  return `${role.weight} ${units(role.size)}/${units(role.lineHeight)} AdaUI,sans-serif`;
}

// A nine-slice edge as whole CSS px: round(edge * s).
export function slice(edge: number): string {
  return `var(${VIEW_PROPERTIES.slice(edge)})`;
}

// The view host's layout properties before the view-scale bridge's first update.
export function viewStyle(edges: readonly number[]): string {
  return `
#${VIEW_HOST_ID}{
  ${VIEW_PROPERTIES.unit}:1;
  ${VIEW_PROPERTIES.areaBottom}:0px;
  ${VIEW_PROPERTIES.areaLeft}:0px;
  ${VIEW_PROPERTIES.areaTop}:0px;
  ${HUD_SIDES.map((side) => `${VIEW_PROPERTIES.hud(side)}:${units(HUD_EDGE)};`).join("\n  ")}
  ${edges.map((edge) => `${VIEW_PROPERTIES.slice(edge)}:${edge}px;`).join("\n  ")}
}

`;
}
