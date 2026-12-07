import type { Vec } from "../data/types.ts";

export function eased(value: number): number {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
}

export const COVER_MS = 833;
export const BURST_PEAK_MS = 520;
export const IGNITION_RADIUS = 60;
const IGNITION_MS = 300;
export const TELEPORT_FLASH_RADIUS = 82;
const TELEPORT_PULSE_MS = 260;
export const TELEPORT_SOURCE_PEAK_MS = TELEPORT_PULSE_MS / 2;
export const TELEPORT_DESTINATION_PEAK_MS = TELEPORT_SOURCE_PEAK_MS + 200;

function teleportPulse(elapsed: number): number {
  return elapsed > 0 && elapsed < TELEPORT_PULSE_MS
    ? Math.sin((Math.PI * elapsed) / TELEPORT_PULSE_MS) ** 2
    : 0;
}

export function cinematicFrame(ms: number, readyMs?: number, teleport = false) {
  const sinceReady = readyMs === undefined ? 0 : Math.max(0, ms - readyMs);
  const seconds = Math.max(0, (ms - COVER_MS) / 1000);
  const arrival = sinceReady >= (teleport ? TELEPORT_DESTINATION_PEAK_MS : BURST_PEAK_MS);
  const bias = teleport ? Number(arrival) : eased(sinceReady / BURST_PEAK_MS);
  const revealAt = teleport
    ? TELEPORT_DESTINATION_PEAK_MS + TELEPORT_PULSE_MS / 2
    : BURST_PEAK_MS + 50;
  const reveal = eased((sinceReady - revealAt) / COVER_MS);
  const drift =
    eased(seconds / 0.2) * (teleport ? 1 - eased(sinceReady / TELEPORT_SOURCE_PEAK_MS) : 1);
  // Keep a small translation through the burst and reveal, easing into the live pivot.
  const bob = drift * (1 - 0.55 * bias) * (1 - reveal);
  const burst = (sinceReady - BURST_PEAK_MS + 50) / 100;
  return {
    arrival,
    bias,
    enter: eased(ms / COVER_MS),
    glow: ms > 0 && ms < IGNITION_MS ? Math.sin((Math.PI * ms) / IGNITION_MS) ** 2 : 0,
    hullVisible: !teleport || sinceReady < TELEPORT_SOURCE_PEAK_MS || arrival,
    offset: { x: 6 * bob * Math.sin(5 * seconds), y: 4 * bob * Math.sin(6 * seconds) },
    pulse: teleport
      ? teleportPulse(sinceReady - (TELEPORT_DESTINATION_PEAK_MS - TELEPORT_SOURCE_PEAK_MS))
      : burst > 0 && burst < 1
        ? Math.sin(Math.PI * burst) ** 0.8
        : 0,
    reveal,
    sourcePulse: teleport ? teleportPulse(sinceReady) : 0,
    turn: 4.9 * drift * (1 - bias) * Math.sin((2 * Math.PI * seconds) / 0.84),
  };
}

export function cinematicHeading(
  source: number,
  target: number,
  bias: number,
  turn: number,
): number {
  const delta = ((target - source + 96) % 64) - 32;
  return (source + delta * bias + turn + 64) % 64;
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
