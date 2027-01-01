import { WARP_COLOURS } from "../data/uiColours.ts";

/** Tints the warp's cover with gently moving, soft bands around the view's centre. */
export function drawWarpPortal(
  context: CanvasRenderingContext2D,
  view: { readonly height: number; readonly width: number },
  ms: number,
): void {
  const centre = { x: view.width / 2, y: view.height / 2 };
  const radius = Math.hypot(centre.x, centre.y);
  const drift = Math.sin(ms / 260);
  const band = context.createRadialGradient(
    centre.x,
    centre.y,
    radius * 0.07,
    centre.x + radius * 0.13 * drift,
    centre.y + radius * 0.08,
    radius,
  );
  for (const [offset, colour] of WARP_COLOURS.bands) {
    band.addColorStop(offset, colour);
  }
  context.globalAlpha = 0.18;
  context.fillStyle = band;
  context.fillRect(0, 0, view.width, view.height);
  context.globalAlpha = 1;
}
