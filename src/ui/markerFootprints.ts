import type { Rect } from "@andornaut/game-kit/runtime/rect";
import { pageRectToFrame } from "@andornaut/game-kit/runtime/view/pagePoint";
import { readFrameTurn } from "@andornaut/game-kit/runtime/web/view/dom/watchFrameTurn";

import { VIEW_PROPERTIES } from "./layout/index.ts";
import { readViewUnit, VIEW_SCALE_EVENT } from "./layoutDom/index.ts";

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

// Changes that never move, show or hide a footprint. The markers are what the footprints place.
// The shield pill keeps its box while the parts inside it redraw, and its mark and rim colours
// pulse. Names, meter values, a portrait's frame and background, and the test status's flight
// coordinates change no box.
const UNMEASURED = [
  ".ada-penny-markers",
  ".ada-shield-drawing",
  ".ada-status-bar > span",
  ".ada-status-recharge",
].join(",");
const UNMEASURED_ATTRIBUTES = new Set([
  "aria-label",
  "aria-valuemax",
  "aria-valuenow",
  "aria-valuetext",
  "data-frame",
  "data-x",
  "data-y",
  "title",
]);
const PAINT_PROPERTIES = /(?:--shield-(?:mark|rim)|background(?:-[a-z]+)*):[^;]*;?/g;
const MOTION_START = ["transitionrun", "animationstart"] as const;

interface FootprintWatch {
  /** Running transitions and animations that can move or fade a measured element. */
  moving: number;
  readonly observer: MutationObserver;
  readonly rectangles: Map<string, Rect[]>;
  stale: boolean;
}
const watches = new WeakMap<HTMLElement, FootprintWatch>();
const tracked = new Set<FootprintWatch>();
const followed = new WeakSet<Animation>();

const withoutPaint = (style: string | null): string =>
  (style ?? "").replace(PAINT_PROPERTIES, "").replace(/\s+/g, " ").trim();

function moves(record: MutationRecord): boolean {
  const target =
    "closest" in record.target ? (record.target as Element) : record.target.parentElement;
  if (!target) {
    return true;
  }
  if (target.closest(UNMEASURED)) {
    return false;
  }
  if (record.type !== "attributes") {
    return true;
  }
  const name = record.attributeName ?? "";
  if (UNMEASURED_ATTRIBUTES.has(name)) {
    return false;
  }
  return (
    name !== "style" || withoutPaint(record.oldValue) !== withoutPaint(target.getAttribute("style"))
  );
}

// Watches everything that can move a footprint under host, so an unchanged frame reads no layout.
function watch(host: HTMLElement): FootprintWatch | undefined {
  const view = host.ownerDocument?.defaultView;
  if (!view || typeof view.MutationObserver !== "function") {
    return undefined;
  }
  const watching = watches.get(host);
  if (watching) {
    return watching;
  }
  // Changes made after a frame's reading arrive here; the reading itself takes the rest.
  const observer = new view.MutationObserver((records) => {
    if (records.some(moves)) {
      next.stale = true;
    }
  });
  const next: FootprintWatch = { moving: 0, observer, rectangles: new Map(), stale: true };
  const tree = {
    attributeOldValue: true,
    attributes: true,
    characterData: true,
    childList: true,
    subtree: true,
  };
  observer.observe(host, tree);
  // The frame turn and the page's own insets and classes sit on the root element.
  observer.observe(host.ownerDocument.documentElement, { attributes: true });
  const invalidate = () => {
    next.stale = true;
  };
  // A CSS transition or animation changes no attribute while it runs.
  for (const name of MOTION_START) {
    host.addEventListener(name, (event) => {
      next.stale = true;
      const target = event.target as Partial<Element> | null;
      if (target?.getAnimations && !target.closest?.(UNMEASURED)) {
        target.getAnimations().forEach(trackFootprintMotion);
      }
    });
  }
  view.addEventListener("resize", invalidate);
  view.addEventListener(VIEW_SCALE_EVENT, invalidate);
  view.visualViewport?.addEventListener("resize", invalidate);
  host.ownerDocument.fonts?.addEventListener?.("loadingdone", invalidate);
  if (typeof view.ResizeObserver === "function") {
    new view.ResizeObserver(invalidate).observe(host);
  }
  watches.set(host, next);
  tracked.add(next);
  return next;
}

/**
 * Keeps the footprints fresh until an animation that moves or fades a measured element ends. A
 * script animation changes no attribute and sends no DOM event, so its caller passes it here.
 */
export function trackFootprintMotion(animation: Animation | undefined): void {
  if (!animation?.finished || followed.has(animation)) {
    return;
  }
  followed.add(animation);
  const running = [...tracked];
  for (const watching of running) {
    watching.moving++;
    watching.stale = true;
  }
  const settle = () => {
    for (const watching of running) {
      watching.moving = Math.max(0, watching.moving - 1);
      watching.stale = true;
    }
  };
  animation.finished.then(settle, settle);
}

/**
 * Actual visible HUD and dialogue rectangles, relative to the canvas's logical game area, or those
 * of the elements selectors matches. A host in a page is measured again only after something that
 * can move a footprint: a change under it or on the root element, a resize, a view-scale change, a
 * font load, or a running transition or animation.
 */
export function markerFootprints(
  doc: Pick<Document, "querySelectorAll">,
  host: HTMLElement | null,
  selectors: string = MARKER_SELECTORS,
): Rect[] {
  if (!host) {
    return [];
  }
  const watching = watch(host);
  if (!watching) {
    return measureFootprints(doc, host, selectors);
  }
  if (watching.observer.takeRecords().some(moves) || watching.stale || watching.moving > 0) {
    watching.stale = false;
    watching.rectangles.clear();
  }
  let rectangles = watching.rectangles.get(selectors);
  if (!rectangles) {
    rectangles = measureFootprints(doc, host, selectors);
    watching.rectangles.set(selectors, rectangles);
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
