import type { Vec } from "../data/types.ts";
import { WARP_COLOURS } from "../data/uiColours.ts";

export const WARP_APEX_MS = 2200;
export const WARP_FLASH_MS = 100;
export const WARP_DURATION_MS = 3000;
export const WARP_SHIP_FRAME = 237;

const IGNITION_START_MS = 1050;
export const IGNITION_TURN_MS = 1200;
const PUSH_START_MS = 1350;
export const WARP_RETURN_MS = WARP_APEX_MS + WARP_FLASH_MS;

export interface WarpFrame {
  readonly distortion: number;
  readonly flash: boolean;
  readonly heading: "source" | "warp" | "arrival";
  readonly ignition: number;
  readonly push: number;
  readonly shipAlpha: number;
  readonly zoom: number;
}

const ease = (from: number, to: number, ms: number): number => {
  const t = Math.max(0, Math.min(1, (ms - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

export function warpFrameAt(ms: number): WarpFrame {
  const wide = ease(0, 360, ms) * (1 - ease(530, IGNITION_START_MS, ms));
  const ignition =
    ease(IGNITION_START_MS, IGNITION_TURN_MS - 35, ms) *
    (1 - ease(IGNITION_TURN_MS + 35, PUSH_START_MS, ms));
  const arrival = ms >= WARP_RETURN_MS;
  const flash = ms >= WARP_APEX_MS && !arrival;
  const pullback = ease(WARP_RETURN_MS, WARP_DURATION_MS, ms);
  const push = arrival ? 1 - pullback : ease(PUSH_START_MS, WARP_APEX_MS - 70, ms);
  return {
    distortion: arrival ? 1 - pullback : ease(PUSH_START_MS, WARP_APEX_MS - 70, ms),
    flash,
    heading: ms < IGNITION_TURN_MS ? "source" : arrival ? "arrival" : "warp",
    ignition,
    push,
    shipAlpha: flash || ignition === 1 ? 0 : 1,
    zoom: 1 - wide / 2 + push,
  };
}

export function warpFlashColour(lightField: boolean): string {
  return lightField ? WARP_COLOURS.lightApex : WARP_COLOURS.darkApex;
}

/** Tint the live distorted field with gently moving, soft bands around the ship. */
export function drawWarpPortal(
  context: CanvasRenderingContext2D,
  view: { readonly height: number; readonly width: number },
  centre: Vec,
  ms: number,
  strength: number,
  arrival: boolean,
): void {
  const radius = Math.hypot(
    Math.max(centre.x, view.width - centre.x),
    Math.max(centre.y, view.height - centre.y),
  );
  const drift = Math.sin(ms / 260);
  const band = context.createRadialGradient(
    centre.x,
    centre.y,
    radius * 0.07,
    centre.x + radius * 0.13 * drift,
    centre.y + radius * 0.08,
    radius,
  );
  for (const [offset, colour] of arrival ? WARP_COLOURS.arrivalBands : WARP_COLOURS.bands) {
    band.addColorStop(offset, colour);
  }
  context.globalAlpha = strength * (arrival ? 0.25 : 0.18);
  context.fillStyle = band;
  context.fillRect(0, 0, view.width, view.height);
  context.globalAlpha = 1;
}
