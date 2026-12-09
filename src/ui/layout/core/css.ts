import { HUD_EDGE } from "../../../data/layout.ts";
import { SCREEN } from "../../../data/screen.ts";
import { NO_INSETS, type Side } from "./playView.ts";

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
  // The game area's left edge in from the view's: playView(view).x.
  areaLeft: "--ada-area-left",
  // The band above the game area: the game area's top edge in from the view's: playView(view).y.
  areaTop: "--ada-area-top",
  // The HUD rect's edges in from the view's matching edges (playView.ts hudRect).
  hud: (side: HudSide) => `--ada-hud-${side}`,
  safe: (side: Side) => `--ada-safe-${side}`,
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

// A safe rect's edge on side, for margin m: the view edge moved in by max(m, inset).
export function safeEdge(side: Side, margin: number): string {
  return `max(var(${VIEW_PROPERTIES.safe(side)}), ${units(margin)})`;
}

// A logical offset in from a safe rect's edge.
export function fromSafeEdge(side: Side, margin: number, offset: number): string {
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
  return `max(calc(var(${VIEW_PROPERTIES.safe("bottom")}) + ${scaled(offset)}), calc(var(${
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

// The full-viewport policy: the page frame's --inset-* are 0px, turned or not, so Kit rules that
// read them add no inset; the UI keeps clear of the safe area through the safe-margin clamp
// (playView.ts).
export function viewStyle(edges: readonly number[]): string {
  return `
html:root,
html:root[data-frame-turn]{
  ${Object.entries(NO_INSETS)
    .map(([side, value]) => `--inset-${side}:${value}px;`)
    .join("\n  ")}
}

#${VIEW_HOST_ID}{
  ${VIEW_PROPERTIES.unit}:1;
  ${VIEW_PROPERTIES.areaBottom}:0px;
  ${VIEW_PROPERTIES.areaLeft}:0px;
  ${VIEW_PROPERTIES.areaTop}:0px;
  ${HUD_SIDES.map((side) => `${VIEW_PROPERTIES.hud(side)}:${units(HUD_EDGE)};`).join("\n  ")}
  ${Object.entries(NO_INSETS)
    .map(([side, value]) => `${VIEW_PROPERTIES.safe(side as Side)}:${value}px;`)
    .join("\n  ")}
  ${edges.map((edge) => `${VIEW_PROPERTIES.slice(edge)}:${edge}px;`).join("\n  ")}
}

`;
}
