import { clamp01 } from "@andornaut/game-kit/runtime/numbers";

import type { Vec } from "../data/types.ts";
import { WARP_COLOURS } from "../data/uiColours.ts";

export const WARP_APEX_MS = 2200;
const WARP_CLOSE_MS = WARP_APEX_MS - 50;
export const WARP_COVER_MS = 100;
export const WARP_REOPEN_MS = WARP_APEX_MS + WARP_COVER_MS;
export const WARP_RETURN_MS = WARP_REOPEN_MS + 90;
export const WARP_DURATION_MS = WARP_RETURN_MS + 700;

const IGNITION_START_MS = 1050;
export const IGNITION_TURN_MS = 1200;
const PUSH_START_MS = 1350;

type IrisPhase = "close" | "covered" | "open";
export interface WarpIris {
  readonly phase: IrisPhase;
  readonly progress: number;
}

export interface WarpFrame {
  readonly distortion: number;
  readonly heading: "source" | "warp" | "arrival";
  readonly iris: WarpIris | null;
  readonly push: number;
  readonly shipAlpha: number;
  readonly zoom: number;
}

const ease = (from: number, to: number, ms: number): number => {
  const t = clamp01((ms - from) / (to - from));
  return t * t * (3 - 2 * t);
};

/** Open to the farthest corner even when the live ship is off-centre. */
export function titleApertureRadius(
  view: { readonly height: number; readonly width: number },
  centre: Vec,
  iris: WarpIris,
): number {
  const farthest = Math.hypot(
    Math.max(centre.x, view.width - centre.x),
    Math.max(centre.y, view.height - centre.y),
  );
  // Leave a logical pixel of clearance for antialiasing at the edge of the hole.
  const fullRadius = farthest + 1;
  const progress = ease(0, 1, iris.progress);
  return fullRadius * (iris.phase === "close" ? 1 - progress : progress);
}

function irisAt(ms: number): WarpIris | null {
  const phase = (name: IrisPhase, from: number, to: number): WarpIris => ({
    phase: name,
    progress: (ms - from) / (to - from),
  });
  if (ms >= IGNITION_START_MS && ms < PUSH_START_MS) {
    const close = IGNITION_TURN_MS - 35;
    const open = IGNITION_TURN_MS + 35;
    if (ms < close) {
      return phase("close", IGNITION_START_MS, close);
    }
    return ms < open ? phase("covered", close, open) : phase("open", open, PUSH_START_MS);
  }
  if (ms < WARP_CLOSE_MS || ms >= WARP_RETURN_MS) {
    return null;
  }
  if (ms < WARP_APEX_MS) {
    return phase("close", WARP_CLOSE_MS, WARP_APEX_MS);
  }
  return ms < WARP_REOPEN_MS
    ? phase("covered", WARP_APEX_MS, WARP_REOPEN_MS)
    : phase("open", WARP_REOPEN_MS, WARP_RETURN_MS);
}

/** Fade the held shield ring through the wide view's return to normal scale. */
export function warpOpeningOpacity(ms: number): number {
  return 1 - ease(530, IGNITION_START_MS, ms);
}

export function warpFrameAt(ms: number, elapsedMs = ms): WarpFrame {
  const wide = ease(0, 360, ms) * warpOpeningOpacity(ms);
  const iris = irisAt(ms);
  const arrival = ms >= WARP_REOPEN_MS;
  const pullback = ease(WARP_RETURN_MS, WARP_DURATION_MS, ms);
  // Finish the close-up as the iris finishes closing, with no hold before the iris.
  const push = arrival ? 1 - pullback : ease(PUSH_START_MS, WARP_APEX_MS, ms);
  const peak = WARP_APEX_MS - 70;
  const distortion = arrival ? 1 - pullback : ease(PUSH_START_MS, peak, ms);
  // Keep the peak moving on the elapsed clock even while the iris waits for a rendered scene.
  const envelope =
    ease(WARP_CLOSE_MS, WARP_APEX_MS, ms) * (1 - ease(WARP_REOPEN_MS, WARP_RETURN_MS, ms));
  const pulse = (1 - Math.cos(((elapsedMs - peak) * Math.PI * 2) / 520)) / 2;
  return {
    distortion: distortion * (1 - 0.28 * envelope * pulse),
    heading: ms < IGNITION_TURN_MS ? "source" : arrival ? "arrival" : "warp",
    iris,
    push,
    shipAlpha: iris?.phase === "covered" ? 0 : 1,
    zoom: 1 - wide / 2 + push,
  };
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
