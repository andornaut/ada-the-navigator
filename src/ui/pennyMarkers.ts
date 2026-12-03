import type { Rect } from "@andornaut/game-kit/runtime/rect";
import { createButton } from "@andornaut/game-kit/runtime/web/ui/dom/button";

import { LIGHT_FIELD } from "../art/index.ts";
import { EDGE_MARKER_GLYPHS } from "../data/edgeMarkers.ts";
import { TASK_COLORS } from "../data/taskCategories.ts";
import { uiIconUrl } from "../data/uiIconUrl.ts";
import { gameAreaPoint } from "../model/edgeMarkers.ts";
import type { PennyMarker } from "../model/pennyMarkers.ts";
import type { Vec } from "../model/types.ts";
import {
  ADA_ACTION_HOLD_MS,
  assertAdaActionBindings,
  assertAdaActionMetadata,
  bindAdaAction,
} from "./actions/index.ts";
import {
  badgeExtent,
  COLOURS,
  font,
  layoutTargetMarkers,
  PENNY_MARKER,
  pixels,
  type PresentedTargetMarker,
  SCROLL,
  SPACING,
  type TargetMarkerExtent,
  teardropPath,
  TYPE,
  units,
  VIEW_PROPERTIES,
} from "./layout/index.ts";
import { frameDeviceOrigin, frameRect, readViewUnit, turnOf } from "./layoutDom/index.ts";
import { chipGlyph, MAP_COLORS, MAP_SYMBOL, UNKNOWN_SIGNAL } from "./map/index.ts";
const { size: SIZE } = PENNY_MARKER;
const RADIUS = SIZE / 2;
/**
 * The threat discs: an identified enemy, heavy or guard. Every other marker, an unidentified
 * enemy and a hostile station included, is a target badge: its Map chip with a pointer.
 */
const THREAT_SYMBOLS = ["enemy", "guard", "heavy"] as const;
type ThreatSymbol = (typeof THREAT_SYMBOLS)[number];
/** The badge's outer teardrop (its ink edge) and its face, inset by the edge. */
const EDGE_PATH = teardropPath(RADIUS, PENNY_MARKER.pointer.apex);
const FACE_PATH = teardropPath(RADIUS - MAP_SYMBOL.edge, PENNY_MARKER.pointer.faceApex);
/** The tracked marker's label pill and quest badge (gameplay/quests.md "Tracked quest objective"). */
const TRACKED = { badge: 16, gap: SPACING.rowGap, glyph: 12, padding: 4 } as const;
export const PENNY_MARKERS_STYLE = `
.ada-penny-markers{position:absolute;inset:0;overflow:hidden;pointer-events:none;z-index:1}
.ada-penny-marker{position:absolute;box-sizing:border-box;width:${units(SIZE)};
height:${units(SIZE)};border:0;border-radius:50%;display:grid;place-items:center;
color:${MAP_COLORS.ink};background:none;forced-color-adjust:none}
button.ada-penny-marker{appearance:none;padding:0;pointer-events:auto;cursor:pointer}
button.ada-penny-marker:focus-visible{outline:none}
.ada-penny-shape{position:absolute;left:${units(RADIUS - PENNY_MARKER.pointer.apex)};
top:${units(RADIUS - PENNY_MARKER.pointer.apex)};width:${units(2 * PENNY_MARKER.pointer.apex)};
height:${units(2 * PENNY_MARKER.pointer.apex)};overflow:visible;pointer-events:none}
.ada-penny-edge{fill:${MAP_COLORS.ink}}
.ada-penny-face{fill:var(--marker-face)}
button.ada-penny-marker:focus-visible .ada-penny-face{
fill:color-mix(in srgb,var(--marker-face) 65%,${MAP_COLORS.hull})}
.ada-penny-glyph{position:relative;width:${units(MAP_SYMBOL.glyph)};height:${units(MAP_SYMBOL.glyph)};
background:currentColor;mask:var(--glyph) center / contain no-repeat;
-webkit-mask:var(--glyph) center / contain no-repeat}
${THREAT_SYMBOLS.map(
  (kind) => `
.ada-penny-marker[data-threat="${kind}"]{
width:${units(EDGE_MARKER_GLYPHS[kind].disc)};height:${units(EDGE_MARKER_GLYPHS[kind].disc)};
background:var(--marker-face)}
.ada-penny-marker[data-threat="${kind}"][data-light="true"]{
box-shadow:0 0 0 ${units(LIGHT_FIELD.markerOutline)} ${MAP_COLORS.ink}}
.ada-penny-marker[data-threat="${kind}"] .ada-penny-glyph,
.ada-penny-marker[data-threat="${kind}"] .ada-penny-shape{display:none}
`,
).join("")}
.ada-penny-marker[data-threat="guard"] .ada-penny-glyph{
display:block;width:${units(EDGE_MARKER_GLYPHS.guard.bar.width)};height:${units(EDGE_MARKER_GLYPHS.guard.bar.height)};
mask:none;-webkit-mask:none}
.ada-penny-tracked{position:absolute;display:flex;align-items:center;gap:${units(TRACKED.padding)};
box-sizing:border-box;padding:0 ${units(TRACKED.padding * 2)} 0 ${units(TRACKED.padding)};
height:${units(TRACKED.badge + 2 * TRACKED.padding)};border-radius:${units(TRACKED.badge)};
background:color-mix(in srgb,${MAP_COLORS.ink} 65%,transparent);color:${COLOURS.cream};
font:${font(TYPE.label)};
white-space:nowrap;pointer-events:none}
.ada-penny-tracked-badge{flex:none;display:grid;place-items:center;box-sizing:border-box;
width:${units(TRACKED.badge)};height:${units(TRACKED.badge)};border-radius:50%;
background:var(--marker-face);box-shadow:inset 0 0 0 ${units(MAP_SYMBOL.edge)} ${MAP_COLORS.ink};
color:${MAP_COLORS.ink}}
.ada-penny-tracked-badge::before{content:"";width:${units(TRACKED.glyph)};height:${units(TRACKED.glyph)};
background:currentColor;mask:url('${uiIconUrl("map-destination")}') center / contain no-repeat;
-webkit-mask:url('${uiIconUrl("map-destination")}') center / contain no-repeat}
@media (forced-colors:active){
  .ada-penny-marker{color:ButtonText}
  .ada-penny-face{fill:ButtonFace}
  .ada-penny-edge{fill:ButtonText}
  button.ada-penny-marker:focus-visible{color:HighlightText}
  button.ada-penny-marker:focus-visible .ada-penny-face{fill:Highlight}
  .ada-penny-tracked{forced-color-adjust:none;background:ButtonFace;color:ButtonText}
  .ada-penny-tracked-badge{forced-color-adjust:none;background:ButtonFace;
    box-shadow:inset 0 0 0 ${units(MAP_SYMBOL.edge)} ButtonText;color:ButtonText}
}

`;
const threatSymbol = (symbol: PennyMarker["symbol"]): symbol is ThreatSymbol =>
  (THREAT_SYMBOLS as readonly string[]).includes(symbol);
/** Whether a marker draws as a threat disc rather than a target badge. */
const threatDisc = (marker: Pick<PennyMarker, "identified" | "symbol">): boolean =>
  marker.identified && threatSymbol(marker.symbol);
const markerNames: Readonly<Record<PennyMarker["symbol"], string>> = {
  beacon: "Beacon",
  destination: "Destination",
  enemy: "Enemy",
  growers: "Outpost",
  guard: "Guard",
  heavy: "Heavy ship",
  holodisk: "Holodisk",
  hostileStation: "Hostile station",
  job: "Job objective",
  nebula: "Nebula",
  salvagers: "Outpost",
  stardust: "Stardust cache",
  station: "Station",
  workshop: "Outpost",
  wreck: "Wreck",
};

export function markerName(marker: Pick<PennyMarker, "identified" | "symbol">): string {
  return marker.identified ? markerNames[marker.symbol] : UNKNOWN_SIGNAL;
}

/** A badge's glyph, the same file as its target's Map chip: `?` until the target is identified. */
export function pennyGlyph(marker: PennyMarker): string | null {
  if (threatDisc(marker)) {
    return null;
  }
  // A seen cache: the map-stardust mask its Map chip draws.
  if (marker.identified && marker.item === "stardust") {
    return uiIconUrl(chipGlyph({ symbol: "stardust" })!);
  }
  const symbol = threatSymbol(marker.symbol) ? "destination" : marker.symbol;
  const key = chipGlyph({
    identified: marker.identified,
    ...(marker.jobType ? { jobType: marker.jobType } : {}),
    symbol,
  });
  return key ? uiIconUrl(key) : null;
}

/**
 * A marker's face: the field's `threat` red for an identified enemy or hostile station, the same
 * red as its Map chip, else its task tint.
 */
export function pennyFace(marker: PennyMarker, threat: string): string {
  return threatDisc(marker) || (marker.identified && marker.symbol === "hostileStation")
    ? threat
    : TASK_COLORS[marker.taskCategory ?? "generic"];
}
/**
 * Opaque paint only: a threat disc with its light-field outline, or a badge's disc and pointer on
 * `bearing` (badgeExtent). A badge takes no light-field outline.
 */
export function pennyMarkerInkExtent(marker: PennyMarker, light: boolean, bearing = 0) {
  if (marker.identified && threatSymbol(marker.symbol)) {
    const diameter =
      EDGE_MARKER_GLYPHS[marker.symbol].disc + (light ? 2 * LIGHT_FIELD.markerOutline : 0);
    return {
      height: Math.max(
        diameter,
        marker.symbol === "guard" ? EDGE_MARKER_GLYPHS.guard.bar.height : 0,
      ),
      width: Math.max(diameter, marker.symbol === "guard" ? EDGE_MARKER_GLYPHS.guard.bar.width : 0),
    };
  }
  return badgeExtent(bearing);
}
type PresentedPennyMarker = PennyMarker & Pick<PresentedTargetMarker, "onScreen" | "trackedLabel">;

interface DirectionStyle {
  readonly blocked?: readonly Rect[];
  readonly color: string;
  /** Whether the field draws foreground edges, so each enemy marker draws over its outline. */
  readonly light: boolean;
  readonly markerShown?: (marker: PennyMarker) => void;
  readonly reducedMotion?: boolean;
  readonly threat?: string;
}
interface MarkerActions {
  readonly available: () => boolean;
  readonly open: (marker: PennyMarker, origin: HTMLElement) => void;
}

const SVG = "http://www.w3.org/2000/svg";

/** A badge's pointer: its ink teardrop under its face teardrop, in a group turned to the bearing. */
function badgeShape(doc: Pick<Document, "createElementNS">): {
  readonly svg: SVGSVGElement;
  readonly turn: SVGGElement;
} {
  const apex = PENNY_MARKER.pointer.apex;
  const svg = doc.createElementNS(SVG, "svg");
  svg.setAttribute("class", "ada-penny-shape");
  svg.setAttribute("viewBox", `${-apex} ${-apex} ${2 * apex} ${2 * apex}`);
  svg.setAttribute("aria-hidden", "true");
  const turn = doc.createElementNS(SVG, "g");
  for (const [name, path] of [
    ["ada-penny-edge", EDGE_PATH],
    ["ada-penny-face", FACE_PATH],
  ] as const) {
    const shape = doc.createElementNS(SVG, "path");
    shape.setAttribute("class", name);
    shape.setAttribute("d", path);
    turn.append(shape);
  }
  svg.append(turn);
  return { svg, turn };
}

/** The screen bearing, in radians, from Ada toward a marker's target, or down onto it on screen. */
function markerBearing(player: Vec, marker: PresentedPennyMarker): number {
  if (marker.identified && marker.onScreen) {
    return Math.PI / 2;
  }
  const from = gameAreaPoint(player, player);
  const to = gameAreaPoint(player, marker);
  return Math.atan2(to.y - from.y, to.x - from.x);
}

/**
 * The top-left of the tracked label of `size` beside a marker centred at `at`: past `clearance`
 * on the marker's side toward `centre`, beside it from a side edge and below or above it from the
 * top or bottom edge.
 */
export function trackedLabelPosition(
  at: Vec,
  centre: Vec,
  size: { readonly height: number; readonly width: number },
  clearance: number,
): Vec {
  const dx = centre.x - at.x;
  const dy = centre.y - at.y;
  if (Math.abs(dx) >= Math.abs(dy)) {
    return {
      x: dx >= 0 ? at.x + clearance : at.x - clearance - size.width,
      y: at.y - size.height / 2,
    };
  }
  return {
    x: at.x - size.width / 2,
    y: dy >= 0 ? at.y + clearance : at.y - clearance - size.height,
  };
}

/** The map's glyphs and faces on every badge; the threat discs keep their own art. */
export function createPennyMarkerLayer(
  doc: Pick<Document, "createElement" | "createElementNS">,
  parent: Pick<HTMLElement, "append">,
  actions?: MarkerActions,
) {
  const layer = doc.createElement("div");
  layer.className = "ada-penny-markers";
  if (!actions) {
    layer.setAttribute("aria-hidden", "true");
  }
  parent.append(layer);
  type Entry = { element: HTMLElement; marker: PennyMarker; dispose?: () => void };
  const nodes = new Map<string, Entry>();
  let previousObjective: { id: string; label: string } | undefined;
  let pulse: Animation | undefined;
  let trackedLabel: HTMLElement | undefined;
  let trackedText: HTMLElement | undefined;
  // Each badge's pointer group, turned to its bearing on every placement.
  const turns = new WeakMap<HTMLElement, Element>();
  function createActionEntry({ available, open }: MarkerActions, marker: PennyMarker): Entry {
    const kit = createButton(layer.ownerDocument, {
      appearance: { layout: "caller" },
      content: { kind: "icon", name: markerName(marker) },
      getAction: () => binding,
      getState: (button) => ({
        availability: button.hidden
          ? { kind: "omitted" }
          : button.disabled
            ? { kind: "disabled" }
            : { kind: "available" },
      }),
      rule: { holdMs: ADA_ACTION_HOLD_MS, slopPx: SCROLL.dragThreshold },
    });
    const node = kit.element;
    const binding = bindAdaAction(
      {
        click: {
          availability: () => ({ kind: "available" }),
          run: () => open(item.marker, node),
        },
        current: () => available(),
        nativeClickOwner: "factory",
        slopPx: () => SCROLL.dragThreshold * readViewUnit(node),
      },
      node,
    );
    const item: Entry = {
      dispose() {
        binding.dispose();
        kit.dispose();
      },
      element: node,
      marker,
    };
    return item;
  }
  const view = {
    destroy() {
      pulse?.cancel();
      trackedLabel?.remove();
      trackedLabel = undefined;
      for (const entry of nodes.values()) {
        entry.dispose?.();
      }
      layer.remove();
      nodes.clear();
    },
    place(
      player: Vec,
      area: Rect,
      directionStyle: DirectionStyle | undefined,
      markers: readonly PresentedPennyMarker[],
      acknowledge = true,
    ) {
      const style: DirectionStyle = directionStyle ?? {
        color: TASK_COLORS.story,
        light: false,
      };
      const shown = new Set<string>();
      let tracked: { face: string; id: string; label: string; node: HTMLElement } | undefined;
      for (const marker of markers) {
        let entry = nodes.get(marker.id);
        if (!entry) {
          const item: Entry = actions
            ? createActionEntry(actions, marker)
            : { element: doc.createElement("div"), marker };
          const node = item.element;
          try {
            // Penny markers paint their own face and focus cue.
            node.className = "ada-penny-marker";
            const glyph = doc.createElement("span");
            glyph.className = "ada-penny-glyph";
            const shape = badgeShape(doc);
            turns.set(node, shape.turn);
            node.replaceChildren(shape.svg, glyph);
            if (actions) {
              assertAdaActionMetadata(node);
            }
            layer.append(node);
            if (actions) {
              assertAdaActionBindings(node);
            }
          } catch (error) {
            item.dispose?.();
            node.remove();
            throw error;
          }
          entry = item;
          nodes.set(marker.id, entry);
        }
        if (actions) {
          const label =
            marker.identified && marker.trackedLabel ? "Tracked quest marker" : markerName(marker);
          if (entry.element.getAttribute("aria-label") !== label) {
            entry.element.setAttribute("aria-label", label);
          }
        }
        entry.marker = marker;
        const node = entry.element;
        node.dataset.identified = String(marker.identified);
        node.dataset.light = String(style.light);
        if (threatDisc(marker)) {
          node.dataset.threat = marker.symbol;
        } else {
          delete node.dataset.threat;
        }
        turns
          .get(node)
          ?.setAttribute("transform", `rotate(${(markerBearing(player, marker) * 180) / Math.PI})`);
        if (marker.identified) {
          node.dataset.target = marker.id;
          node.dataset.symbol = marker.symbol;
        } else {
          delete node.dataset.target;
          delete node.dataset.symbol;
        }
        // An identified enemy or hostile station is threat red even as a task target.
        const face = pennyFace(marker, style.threat ?? style.color);
        node.style.setProperty("--marker-face", face);
        const glyph = pennyGlyph(marker);
        if (glyph) {
          node.style.setProperty("--glyph", `url('${glyph}')`);
        } else {
          node.style.removeProperty("--glyph");
        }
        const label = marker.identified ? marker.trackedLabel : undefined;
        if (label) {
          node.dataset.tracked = "true";
          tracked = { face, id: marker.id, label, node };
        } else {
          delete node.dataset.tracked;
        }
        shown.add(marker.id);
      }
      if (style.reducedMotion || !tracked) {
        pulse?.cancel();
        pulse = undefined;
      }
      if (tracked) {
        const { id, label, node } = tracked;
        if (previousObjective?.id !== id || previousObjective.label !== label) {
          pulse?.cancel();
          pulse = style.reducedMotion
            ? undefined
            : node.animate?.(
                [{ opacity: 0.55 }, { opacity: 1 }, { opacity: 0.72 }, { opacity: 1 }],
                { duration: 360 },
              );
          previousObjective = { id, label };
        }
      } else if (shown.size > 0) {
        previousObjective = undefined;
      }
      const unit = readViewUnit(layer);
      const dpr = globalThis.devicePixelRatio || 1;
      const scale = unit * dpr;
      const layerStyle = getComputedStyle(layer);
      const areaLeft = parseFloat(layerStyle.getPropertyValue(VIEW_PROPERTIES.areaLeft)) || 0;
      const areaTop = parseFloat(layerStyle.getPropertyValue(VIEW_PROPERTIES.areaTop)) || 0;
      const turn = turnOf(layer);
      const grid = frameDeviceOrigin(turn, layer.getBoundingClientRect(), dpr);
      const extents = new Map<string, TargetMarkerExtent>();
      const paintSizes = new Map<
        string,
        {
          height: number;
          width: number;
        }
      >();
      for (const marker of markers) {
        const { element: node } = nodes.get(marker.id)!;
        const page = node.getBoundingClientRect();
        const body = frameRect(turn, page, page);
        // A badge is its 28 disc and pointer, drawn to known geometry; a threat disc is measured.
        if (!threatDisc(marker)) {
          paintSizes.set(marker.id, { height: SIZE, width: SIZE });
          extents.set(marker.id, badgeExtent(markerBearing(player, marker)));
          continue;
        }
        const paint = { height: body.height / unit, width: body.width / unit };
        paintSizes.set(marker.id, paint);
        // The measured disc, and its light-field outline on every side.
        const outline = style.light ? 2 * LIGHT_FIELD.markerOutline : 0;
        extents.set(marker.id, { height: paint.height + outline, width: paint.width + outline });
      }
      const placements = layoutTargetMarkers(
        {
          area,
          blocked: style.blocked ?? [],
          extent: (target) => extents.get(target.id)!,
          gap: SPACING.rowGap,
          player,
          raster: {
            origin: { x: grid.x + areaLeft * dpr, y: grid.y + areaTop * dpr },
            scale,
          },
        },
        markers,
      );
      for (const { at, crowded, target } of placements) {
        const { element: node } = nodes.get(target.id)!;
        node.dataset.crowded = String(crowded);
        const paint = paintSizes.get(target.id)!;
        node.style.left = pixels(areaLeft + (at.x - paint.width / 2) * unit);
        node.style.top = pixels(areaTop + (at.y - paint.height / 2) * unit);
        if (acknowledge) {
          style.markerShown?.(target);
        }
      }
      // The tracked marker's quest badge and short target label sit beside its chip, on the side
      // toward Ada, and follow it (gameplay/quests.md "Tracked quest objective").
      const trackedAt = tracked && placements.find(({ target }) => target.id === tracked.id);
      if (tracked && trackedAt && !trackedAt.target.onScreen) {
        if (!trackedLabel) {
          trackedLabel = doc.createElement("div");
          trackedLabel.className = "ada-penny-tracked";
          trackedLabel.setAttribute("aria-hidden", "true");
          const badge = doc.createElement("span");
          badge.className = "ada-penny-tracked-badge";
          trackedText = doc.createElement("span");
          trackedLabel.replaceChildren(badge, trackedText);
        }
        if (trackedLabel.parentElement !== layer) {
          layer.append(trackedLabel);
        }
        trackedLabel.style.setProperty("--marker-face", tracked.face);
        if (trackedText && trackedText.textContent !== tracked.label) {
          trackedText.textContent = tracked.label;
        }
        const box = frameRect(
          turn,
          layer.getBoundingClientRect(),
          trackedLabel.getBoundingClientRect(),
        );
        const size = { height: box.height / unit, width: box.width / unit };
        const placed = trackedLabelPosition(
          trackedAt.at,
          gameAreaPoint(player, player),
          size,
          RADIUS + TRACKED.gap,
        );
        trackedLabel.style.left = pixels(areaLeft + placed.x * unit);
        trackedLabel.style.top = pixels(areaTop + placed.y * unit);
      } else {
        trackedLabel?.remove();
      }
      for (const [id, { dispose, element }] of nodes) {
        if (!shown.has(id)) {
          dispose?.();
          element.remove();
          nodes.delete(id);
        }
      }
    },
  };
  return view;
}
