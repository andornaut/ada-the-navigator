import { easeProgress } from "@andornaut/game-kit/runtime/motion";

import type { Vec } from "../data/types.ts";

export const COVER_MS = 833;
/** The jump sounds no earlier than this into a warp, so its swell can rise (art/flight-sound.md). */
export const JUMP_MIN_MS = 1250;
export const IGNITION_RADIUS = 60;
const IGNITION_MS = 300;
export const TELEPORT_FLASH_RADIUS = 105;
const TELEPORT_PULSE_MS = 260;
export const TELEPORT_SOURCE_PEAK_MS = TELEPORT_PULSE_MS / 2;
const TELEPORT_DESTINATION_PEAK_MS = TELEPORT_SOURCE_PEAK_MS + 200;

function teleportPulse(elapsed: number): number {
  return elapsed > 0 && elapsed < TELEPORT_PULSE_MS
    ? Math.sin((Math.PI * elapsed) / TELEPORT_PULSE_MS) ** 2
    : 0;
}

/** The destination's opaque time, from the arrival's start until the cover begins to open. */
export function revealAfterMs(hulls: { source: boolean; destination: boolean }): number {
  if (!hulls.source && !hulls.destination) {
    return 0;
  }
  const lastPeak =
    hulls.source && hulls.destination ? TELEPORT_DESTINATION_PEAK_MS : TELEPORT_SOURCE_PEAK_MS;
  return lastPeak + TELEPORT_PULSE_MS / 2;
}

export function cinematicFrame(
  ms: number,
  readyMs: number | undefined,
  hulls: { source: boolean; destination: boolean },
) {
  const sinceReady = readyMs === undefined ? 0 : Math.max(0, ms - readyMs);
  const destinationPeak = hulls.source ? TELEPORT_DESTINATION_PEAK_MS : TELEPORT_SOURCE_PEAK_MS;
  const revealAt = revealAfterMs(hulls);
  const arrival = hulls.destination && sinceReady >= destinationPeak;
  return {
    arrival,
    destinationPeak,
    enter: easeProgress("smoothstep", ms / COVER_MS),
    glow:
      hulls.source && ms > 0 && ms < IGNITION_MS ? Math.sin((Math.PI * ms) / IGNITION_MS) ** 2 : 0,
    hullVisible: (hulls.source && sinceReady < TELEPORT_SOURCE_PEAK_MS) || arrival,
    pulse: hulls.destination
      ? teleportPulse(sinceReady - destinationPeak + TELEPORT_SOURCE_PEAK_MS)
      : 0,
    reveal: easeProgress("smoothstep", (sinceReady - revealAt) / COVER_MS),
    sourcePulse: hulls.source ? teleportPulse(sinceReady) : 0,
  };
}

// The polygon's inradius exceeds the farthest viewport corner at full coverage.
export function traceWarpDisc(
  ctx: CanvasRenderingContext2D,
  view: { width: number; height: number },
  centre: Vec,
  progress: number,
): void {
  const reach =
    1 +
    Math.hypot(
      Math.max(centre.x, view.width - centre.x),
      Math.max(centre.y, view.height - centre.y),
    );
  ctx.beginPath();
  for (let i = 0; i < 96; i++) {
    const angle = (i * Math.PI) / 48;
    const radius =
      (progress *
        reach *
        (1 + 0.1 * Math.sin(3 * angle + 0.4) + 0.06 * Math.cos(5 * angle - 0.7))) /
      (0.84 * Math.cos(Math.PI / 96));
    const x = centre.x + radius * Math.cos(angle);
    const y = centre.y + radius * Math.sin(angle);
    if (i === 0) {
      ctx.moveTo(x, y);
    } else {
      ctx.lineTo(x, y);
    }
  }
  ctx.closePath();
  ctx.clip("evenodd");
}
