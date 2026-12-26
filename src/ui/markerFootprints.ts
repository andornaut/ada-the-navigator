import type { Rect } from "@andornaut/game-kit/runtime/rect";
import { pageRectToFrame } from "@andornaut/game-kit/runtime/view/pagePoint";
import { readFrameTurn } from "@andornaut/game-kit/runtime/web/view/dom/watchFrameTurn";

import { VIEW_PROPERTIES } from "./layout/index.ts";
import { readViewUnit } from "./layoutDom/index.ts";

const MARKER_SELECTORS = [
  ".ada-status",
  ".ada-shield",
  ".ada-weapon-selector",
  ".ada-ammo",
  ".ada-pips",
  ".ada-ammo-gain",
  ".ada-pause",
  ".ada-use",
  ".ada-status-tick",
  ".ada-conversation",
  ".ada-conversation-name",
  ".ada-conversation-portrait",
  "#game-status",
  "#save-status",
].join(",");

/** The top HUD row that a tracked label clears while the boss bar shows. */
export const BOSS_ROW_SELECTORS =
  ".ada-boss-hud,.ada-pause,.ada-status,.ada-weapon-selector,.ada-ammo";

/** How long a measurement holds, in ms: a panel that opens or moves is avoided this much later. */
const MEASURE_MS = 100;

const measured = new WeakMap<HTMLElement, { at: number; readonly found: Map<string, Rect[]> }>();

/**
 * Actual visible HUD and dialogue rectangles, relative to the canvas's logical game area, or those
 * of the elements selectors matches. Layout is read once every MEASURE_MS, not in every frame.
 */
export function markerFootprints(
  doc: Pick<Document, "querySelectorAll">,
  host: HTMLElement | null,
  selectors: string = MARKER_SELECTORS,
): Rect[] {
  if (!host) {
    return [];
  }
  const now = performance.now();
  let held = measured.get(host);
  if (!held || now - held.at >= MEASURE_MS) {
    held = { at: now, found: new Map() };
    measured.set(host, held);
  }
  let rectangles = held.found.get(selectors);
  if (!rectangles) {
    rectangles = measureFootprints(doc, host, selectors);
    held.found.set(selectors, rectangles);
  }
  // The caller adds its own rectangles to the list.
  return [...rectangles];
}

function measureFootprints(
  doc: Pick<Document, "querySelectorAll">,
  host: HTMLElement,
  selectors: string,
): Rect[] {
  const origin = host.getBoundingClientRect();
  const turn = readFrameTurn(host.ownerDocument.documentElement);
  const unit = readViewUnit(host);
  const hostStyle = getComputedStyle(host);
  const left = parseFloat(hostStyle.getPropertyValue(VIEW_PROPERTIES.areaLeft)) || 0;
  const top = parseFloat(hostStyle.getPropertyValue(VIEW_PROPERTIES.areaTop)) || 0;
  const rectangles: Rect[] = [];
  for (const node of doc.querySelectorAll<HTMLElement>(selectors)) {
    if (node.closest("[hidden]") || node.getClientRects().length === 0) {
      continue;
    }
    const style = getComputedStyle(node);
    if (style.display === "none" || style.visibility === "hidden" || Number(style.opacity) === 0) {
      continue;
    }
    const bounds = node.getBoundingClientRect();
    if (bounds.width <= 0 || bounds.height <= 0) {
      continue;
    }
    const box = pageRectToFrame(turn, origin, bounds);
    rectangles.push({
      height: box.height / unit,
      width: box.width / unit,
      x: (box.x - left) / unit,
      y: (box.y - top) / unit,
    });
  }
  return rectangles;
}
