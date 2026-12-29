import { clampFromMinimum } from "@andornaut/game-kit/runtime/numbers";
import { type Rect, rectContains, rectsOverlap, type Size } from "@andornaut/game-kit/runtime/rect";
import { frameGridOrigin, pageRectToFrame } from "@andornaut/game-kit/runtime/view/pagePoint";
import { renderScale } from "@andornaut/game-kit/runtime/view/renderScale";
import {
  writeAttribute,
  writeData,
  writeHidden,
} from "@andornaut/game-kit/runtime/web/ui/dom/domWrite";
import { readFrameTurn } from "@andornaut/game-kit/runtime/web/view/dom/watchFrameTurn";

import { LIGHT_FIELD } from "../art/index.ts";
import { type BossMarkerKind, EDGE_MARKER_GLYPHS } from "../data/edgeMarkers.ts";
import { TASK_COLORS } from "../data/taskCategories.ts";
import type { Vec } from "../data/types.ts";
import { uiIconUrl } from "../data/uiIconUrl.ts";
import { gameAreaPoint, type PennyMarker } from "../model/index.ts";
import { adaActions } from "./actions/index.ts";
import {
  chipBadgeExtent,
  clearWorldMarkerUse,
  COLOURS,
  font,
  layoutTargetMarkers,
  PENNY_MARKER,
  pixels,
  type PresentedTargetMarker,
  SPACING,
  targetMarkerBounds,
  type TargetMarkerExtent,
  teardropPath,
  TYPE,
  units,
  VIEW_PROPERTIES,
} from "./layout/index.ts";
import { readViewUnit, viewEpoch } from "./layoutDom/index.ts";
import {
  chipBadgeStyle,
  chipGlyph,
  MAP_COLORS,
  MAP_SYMBOL,
  MAP_THREAT_OUTLINE,
  UNKNOWN_SIGNAL,
} from "./map/index.ts";
import { createTrackedBadge, TRACKED_BADGE } from "./trackedBadge.ts";
const { size: SIZE } = PENNY_MARKER;
const RADIUS = SIZE / 2;
/**
 * The threat discs: an identified enemy, heavy, guard or boss. Every other marker, an unidentified
 * enemy and a hostile station included, is a target badge: its Map chip with a pointer.
 */
const THREAT_SYMBOLS = ["enemy", "guard", "heavy", "optionalBoss", "storyBoss"] as const;
type ThreatSymbol = (typeof THREAT_SYMBOLS)[number];
/** Each boss marker's ring (art/space-palette.md "Threat discs"). */
const BOSS_RINGS: Readonly<Record<BossMarkerKind, string>> = {
  optionalBoss: COLOURS.stardustTick,
  storyBoss: TASK_COLORS.story,
};
const BOSS_SYMBOLS = ["optionalBoss", "storyBoss"] as const;
const bossSymbol = (symbol: PennyMarker["symbol"]): symbol is BossMarkerKind =>
  Object.hasOwn(BOSS_RINGS, symbol);
/** The badge's outer teardrop (its ink edge) and its face, inset by the edge. */
const EDGE_PATH = teardropPath(RADIUS, PENNY_MARKER.pointer.apex);
const FACE_PATH = teardropPath(RADIUS - MAP_SYMBOL.edge, PENNY_MARKER.pointer.faceApex);
/** The tracked marker's label pill and quest badge (gameplay/quests.md "Tracked quest objective"). */
const TRACKED = { gap: SPACING.rowGap, padding: 4 } as const;
/**
 * A threat mark's outline (art/galaxies.md "Dark fields"): ink on a light field, white on a dark
 * one, at the same width on every field.
 */
const THREAT_OUTLINE = {
  dark: MAP_THREAT_OUTLINE,
  light: MAP_COLORS.ink,
  width: LIGHT_FIELD.markerOutline,
} as const;
/** How far a threat disc's outline, or a boss's ring between its ink lines, reaches past it. */
function threatOutlineWidth(kind: ThreatSymbol): number {
  if (!bossSymbol(kind)) {
    return THREAT_OUTLINE.width;
  }
  const { line, ring } = EDGE_MARKER_GLYPHS[kind];
  return line + ring + line;
}
/** A boss's outline, the same on every field and above the discs of its escorts. */
function bossMarkerStyle(kind: BossMarkerKind): string {
  const { cross, line, ring } = EDGE_MARKER_GLYPHS[kind];
  const marker = `.ada-penny-marker[data-threat="${kind}"]`;
  const stroke = `width:${units(cross.width)};height:${units(cross.height)}`;
  return `
${marker},${marker}[data-light="true"]{z-index:1;
box-shadow:0 0 0 ${units(line)} ${MAP_COLORS.ink},
0 0 0 ${units(line + ring)} ${BOSS_RINGS[kind]},
0 0 0 ${units(line + ring + line)} ${MAP_COLORS.ink}}
${marker} .ada-penny-glyph{
display:block;${stroke};mask:none;-webkit-mask:none;rotate:45deg}
${marker} .ada-penny-glyph::after{
content:"";position:absolute;inset:0;background:currentColor;rotate:90deg}
`;
}
export const PENNY_MARKERS_STYLE = `
.ada-penny-markers{position:absolute;inset:0;overflow:hidden;pointer-events:none;z-index:1}
.ada-penny-marker{position:absolute;box-sizing:border-box;width:${units(SIZE)};
height:${units(SIZE)};border:0;border-radius:50%;display:grid;place-items:center;
color:${MAP_COLORS.ink};background:none;forced-color-adjust:none}
.ada-penny-marker[hidden]{display:none}
button.ada-penny-marker{appearance:none;padding:0;overflow:visible;pointer-events:auto;cursor:pointer}
.ada-penny-shape{position:absolute;left:${units(RADIUS - PENNY_MARKER.pointer.apex)};
top:${units(RADIUS - PENNY_MARKER.pointer.apex)};width:${units(2 * PENNY_MARKER.pointer.apex)};
height:${units(2 * PENNY_MARKER.pointer.apex)};overflow:visible;pointer-events:none}
${chipBadgeStyle(".ada-penny-marker>.ada-penny-repeat")}
/* The pointer outside the disc's rim draws again over the chip badges, so it stays whole. */
.ada-penny-pointer{z-index:2;
-webkit-mask:radial-gradient(circle at 50% 50%,transparent ${units(RADIUS)},${MAP_COLORS.ink} ${units(RADIUS)});
mask:radial-gradient(circle at 50% 50%,transparent ${units(RADIUS)},${MAP_COLORS.ink} ${units(RADIUS)})}
.ada-penny-edge{fill:${MAP_COLORS.ink}}
/* A hostile station's badge is a threat mark: its edge and pointer edge turn white on a dark field. */
@media (forced-colors:none){
  .ada-penny-marker[data-symbol="hostileStation"]:not([data-light="true"]) .ada-penny-edge{
    fill:${THREAT_OUTLINE.dark}}
}
.ada-penny-face{fill:var(--marker-face)}
.ada-penny-glyph{position:relative;width:${units(MAP_SYMBOL.glyph)};height:${units(MAP_SYMBOL.glyph)};
background:currentColor;mask:var(--glyph) center / contain no-repeat;
-webkit-mask:var(--glyph) center / contain no-repeat}
${THREAT_SYMBOLS.map(
  (kind) => `
.ada-penny-marker[data-threat="${kind}"]{
width:${units(EDGE_MARKER_GLYPHS[kind].disc)};height:${units(EDGE_MARKER_GLYPHS[kind].disc)};
background:var(--marker-face);
box-shadow:0 0 0 ${units(THREAT_OUTLINE.width)} ${THREAT_OUTLINE.dark}}
.ada-penny-marker[data-threat="${kind}"][data-light="true"]{
box-shadow:0 0 0 ${units(THREAT_OUTLINE.width)} ${THREAT_OUTLINE.light}}
.ada-penny-marker[data-threat="${kind}"] .ada-penny-glyph,
.ada-penny-marker[data-threat="${kind}"] .ada-penny-shape{display:none}
`,
).join("")}
.ada-penny-marker[data-threat="guard"] .ada-penny-glyph{
display:block;width:${units(EDGE_MARKER_GLYPHS.guard.bar.width)};height:${units(EDGE_MARKER_GLYPHS.guard.bar.height)};
mask:none;-webkit-mask:none}
${BOSS_SYMBOLS.map(bossMarkerStyle).join("")}
.ada-penny-tracked{position:absolute;display:flex;align-items:center;gap:${units(TRACKED.padding)};
box-sizing:border-box;padding:0 ${units(TRACKED.padding * 2)} 0 ${units(TRACKED.padding)};
height:${units(TRACKED_BADGE.size + 2 * TRACKED.padding)};border-radius:${units(TRACKED_BADGE.size)};
background:color-mix(in srgb,${MAP_COLORS.ink} 65%,transparent);color:${COLOURS.cream};
font:${font(TYPE.label)};
white-space:nowrap;pointer-events:none}
.ada-penny-tracked[data-world]{left:50%;bottom:calc(100% + ${units(TRACKED.gap)});translate:-50% 0}
button.ada-penny-marker > .ada-penny-tracked{pointer-events:auto}
.ada-penny-marker[data-use-callout]>:not(.ada-penny-tracked){visibility:hidden}
.ada-penny-marker[data-use-callout]>.ada-penny-tracked[data-world]{bottom:auto;translate:-50% -100%}
@media (forced-colors:active){
  .ada-penny-marker{color:ButtonText}
  .ada-penny-face{fill:ButtonFace}
  .ada-penny-edge{fill:ButtonText}
  .ada-penny-tracked{forced-color-adjust:none;background:ButtonFace;color:ButtonText}
}

`;
const threatSymbol = (symbol: PennyMarker["symbol"]): symbol is ThreatSymbol =>
  (THREAT_SYMBOLS as readonly string[]).includes(symbol);
/** Whether a marker draws as a threat disc rather than a target badge. */
const threatDisc = (marker: Pick<PennyMarker, "identified" | "symbol">): boolean =>
  marker.identified && threatSymbol(marker.symbol);
const markerNames: Readonly<Record<PennyMarker["symbol"], string>> = {
  beacon: "Beacon",
  crystalWeb: "Crystal web",
  destination: "Destination",
  echoShell: "Echo shell",
  eddy: "Eddy",
  enemy: "Enemy",
  geode: "Geode",
  ghostLight: "Ghost light",
  growers: "Outpost",
  guard: "Guard",
  heavy: "Heavy ship",
  holodisk: "Holodisk",
  hostileStation: "Hostile station",
  iceComet: "Ice comet",
  job: "Job objective",
  nebula: "Nebula",
  oldGate: "Old gate",
  optionalBoss: "Boss",
  rogueMoon: "Rogue moon",
  salvagers: "Outpost",
  seedCloud: "Seed cloud",
  spentMine: "Spent mine",
  starNursery: "Star nursery",
  station: "Station",
  storyBoss: "Boss",
  sunstone: "Sunstone",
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
 * Opaque paint only: a threat disc with its outline, on every field, or a badge's disc and pointer
 * on `bearing` with its chip badges (chipBadgeExtent). A badge carries its own edge.
 */
export function pennyMarkerInkExtent(marker: PennyMarker, bearing = 0) {
  if (marker.identified && threatSymbol(marker.symbol)) {
    const diameter = EDGE_MARKER_GLYPHS[marker.symbol].disc + 2 * threatOutlineWidth(marker.symbol);
    return {
      height: Math.max(
        diameter,
        marker.symbol === "guard" ? EDGE_MARKER_GLYPHS.guard.bar.height : 0,
      ),
      width: Math.max(diameter, marker.symbol === "guard" ? EDGE_MARKER_GLYPHS.guard.bar.width : 0),
    };
  }
  return chipBadgeExtent(chipBadges(marker), bearing);
}
/** The chip badges a target badge carries: none on a threat disc. */
function chipBadges(marker: PennyMarker): { repeat: boolean } {
  return { repeat: !threatDisc(marker) && marker.repeat === true };
}
type PresentedPennyMarker = PennyMarker & Pick<PresentedTargetMarker, "onScreen" | "trackedLabel">;

interface DirectionStyle {
  readonly artTops?: ReadonlyMap<string, number> | undefined;
  readonly blocked?: readonly Rect[];
  /** The top HUD row's rectangles while the boss bar shows; empty outside a boss fight. */
  readonly bossRow?: readonly Rect[];
  readonly color: string;
  /**
   * Whether the field is light (`tint.light`): each threat mark's outline is ink there and white on
   * a dark field (art/galaxies.md "Dark fields").
   */
  readonly light: boolean;
  readonly markerShown?: (marker: PennyMarker) => void;
  readonly reducedMotion?: boolean;
  readonly shield?: readonly Rect[];
  readonly threat?: string;
  /** The in-world Use icon's target, its bounds and the Use action's name, its accessible name. */
  readonly useCallout?:
    { readonly id: string; readonly bounds: Rect; readonly label: string } | undefined;
}
interface MarkerActions {
  readonly available: () => boolean;
  readonly open: (marker: PennyMarker, origin: HTMLElement) => void;
}

const SVG = "http://www.w3.org/2000/svg";

/** A badge's pointer: its ink teardrop under its face teardrop, in a group turned to the bearing. */
function badgeShape(
  doc: Pick<Document, "createElementNS">,
  className = "ada-penny-shape",
): {
  readonly svg: SVGSVGElement;
  readonly turn: SVGGElement;
} {
  const apex = PENNY_MARKER.pointer.apex;
  const svg = doc.createElementNS(SVG, "svg");
  svg.setAttribute("class", className);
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

type MarkerEdge = NonNullable<ReturnType<typeof layoutTargetMarkers>[number]["edge"]>;

interface EdgeLabel {
  readonly at: Vec;
  readonly edge: MarkerEdge;
  readonly extent: TargetMarkerExtent;
  readonly id: string;
  readonly size: Pick<Rect, "height" | "width">;
}

// A ray to the midpoint can land a fraction of a pixel beyond it after projection.
const MIDPOINT_EPSILON = 1e-6;

/** Keep a bottom label's normal coordinate and try the nearest free position on either side. */
function clearBottomLabel(
  area: Rect,
  adjacent: readonly Rect[],
  blocked: readonly Rect[],
): Rect | undefined {
  const fits = (box: Rect) =>
    rectContains(area, box) && !blocked.some((other) => rectsOverlap(box, other));
  const direct = adjacent.find(fits);
  if (direct) {
    return direct;
  }

  let nearest: Rect | undefined;
  let distance = Infinity;
  for (const box of adjacent) {
    // A nearest fit is against an obstacle or the edge of the safe area.
    const positions = [area.x, area.x + area.width - box.width];
    for (const obstacle of blocked) {
      if (obstacle.y < box.y + box.height && box.y < obstacle.y + obstacle.height) {
        positions.push(obstacle.x - box.width, obstacle.x + obstacle.width);
      }
    }
    for (const x of positions) {
      const candidate = { ...box, x };
      const shift = Math.abs(x - box.x);
      if (shift < distance && fits(candidate)) {
        nearest = candidate;
        distance = shift;
      }
    }
  }
  return nearest;
}

/** Whether a label sits within `gap` of the boss fight's top HUD row. */
const meetsBossRow = (gap: number, row: readonly Rect[], label: Rect): boolean =>
  spacedRow(gap, row).some((other) => rectsOverlap(label, other));

const spacedRow = (gap: number, row: readonly Rect[]): Rect[] =>
  row.map(({ height, width, x, y }) => ({
    height: height + 2 * gap,
    width: width + 2 * gap,
    x: x - gap,
    y: y - gap,
  }));

/** Lower a label that meets the boss fight's top HUD row until it clears that row and `others`. */
function belowBossRow(
  area: Rect,
  gap: number,
  row: readonly Rect[],
  others: readonly Rect[],
  box: Rect,
): Rect {
  if (!meetsBossRow(gap, row, box)) {
    return box;
  }
  const blocked = [...spacedRow(gap, row), ...others].sort(
    (a, b) => a.y + a.height - b.y - b.height,
  );
  let lowered = box;
  for (const other of blocked) {
    if (rectsOverlap(lowered, other)) {
      lowered = { ...lowered, y: other.y + other.height };
    }
  }
  return rectContains(area, lowered) ? lowered : box;
}

/** Place measured labels along their contacted edges, keeping their markers fixed. */
export function layoutTrackedLabels(
  area: Rect,
  gap: number,
  labels: readonly EdgeLabel[],
  shield: readonly Rect[] = [],
  markers: readonly Rect[] = [],
  bossRow: readonly Rect[] = [],
): ReadonlyMap<string, Vec> {
  const candidates = labels.map(({ at, edge, extent, id, size }) => {
    const axis = edge === "top" || edge === "bottom" ? "x" : "y";
    const across = axis === "x" ? "y" : "x";
    const length = axis === "x" ? "width" : "height";
    const depth = axis === "x" ? "height" : "width";
    const centre = at[axis] + (extent.offset?.[axis] ?? 0);
    const normal = clampFromMinimum(
      area[across],
      area[across] + area[depth] - size[depth],
      at[across] - size[depth] / 2,
    );
    const low = { ...size, x: 0, y: 0 };
    low[axis] = centre - extent[length] / 2 - gap - size[length];
    low[across] = normal;
    const high = { ...low, [axis]: centre + extent[length] / 2 + gap };
    return {
      at: at[axis],
      edge,
      high,
      id,
      low,
      towardHigh: at[axis] <= area[axis] + area[length] / 2 + MIDPOINT_EPSILON,
    };
  });
  candidates.sort(
    (a, b) => a.edge.localeCompare(b.edge) || a.at - b.at || a.id.localeCompare(b.id),
  );

  // Neighbours facing each other give way along their common edge before other edges are resolved.
  for (const [index, first] of candidates.entries()) {
    for (let offset = index + 1; offset < candidates.length; offset++) {
      const second = candidates[offset]!;
      if (first.edge !== second.edge) {
        break;
      }
      if (
        rectsOverlap(
          first.towardHigh ? first.high : first.low,
          second.towardHigh ? second.high : second.low,
        ) &&
        rectContains(area, first.low) &&
        rectContains(area, second.high) &&
        !rectsOverlap(first.low, second.high)
      ) {
        first.towardHigh = false;
        second.towardHigh = true;
      }
    }
  }

  const placed = new Map<string, Rect>();
  const occupied: Rect[] = [];
  for (const { edge, high, id, low, towardHigh } of candidates) {
    const adjacent = towardHigh ? [high, low] : [low, high];
    const fallback = adjacent.find(
      (box) => rectContains(area, box) && !occupied.some((other) => rectsOverlap(box, other)),
    );
    const shieldConflict = (fallback ? [fallback] : adjacent).some((box) =>
      shield.some((other) => rectsOverlap(box, other)),
    );
    const beside =
      edge === "bottom" && shieldConflict
        ? (clearBottomLabel(area, adjacent, [...shield, ...markers, ...occupied]) ?? fallback)
        : fallback;
    if (beside) {
      const box = belowBossRow(area, gap, bossRow, [...markers, ...occupied], beside);
      placed.set(id, box);
      occupied.push(box);
    }
  }
  return placed;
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
  // The tracked highlight's last label, pulse and label pill, by target id.
  const previousObjectives = new Map<string, string>();
  const pulses = new Map<string, Animation>();
  const trackedLabels = new Map<
    string,
    { readonly badge: HTMLElement; readonly pill: HTMLElement; readonly text: HTMLElement }
  >();
  // Each badge's pointer groups, the teardrop's and its overlay's, turned to its bearing on every
  // placement.
  const turns = new WeakMap<HTMLElement, readonly Element[]>();
  // Each badge's chip badges, shown as its marker carries them.
  const badges = new WeakMap<HTMLElement, HTMLElement>();
  function createActionEntry({ available, open }: MarkerActions, marker: PennyMarker): Entry {
    const kit = adaActions(layer).button({
      appearance: { layout: "caller" },
      content: { kind: "icon", name: markerName(marker) },
      getAction: (button) =>
        !button.hidden && available() ? { activate: () => open(item.marker, button) } : null,
      getState: (button) => ({
        availability: button.hidden
          ? { kind: "omitted" }
          : button.disabled
            ? { kind: "disabled" }
            : { kind: "available" },
      }),
      pressFeedback: "manual",
    });
    const node = kit.element;
    const item: Entry = {
      dispose: kit.dispose,
      element: node,
      marker,
    };
    return item;
  }
  // The layer's place and scale and the fixed element sizes, as measured at one view epoch.
  let measured:
    | {
        readonly areaLeft: number;
        readonly areaTop: number;
        readonly at: string;
        readonly layerBounds: DOMRect;
        readonly sizes: Map<string, Size>;
        readonly unit: number;
      }
    | undefined;
  const view = {
    destroy() {
      for (const pulse of pulses.values()) {
        pulse.cancel();
      }
      pulses.clear();
      for (const { pill } of trackedLabels.values()) {
        pill.remove();
      }
      trackedLabels.clear();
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
      targets: readonly PresentedPennyMarker[],
    ) {
      const style: DirectionStyle = directionStyle ?? {
        color: COLOURS.cream,
        light: false,
      };
      const use = style.useCallout;
      const markers = targets.filter((marker) => !marker.useCalloutOnly || marker.id === use?.id);
      const shown = new Set<string>();
      const tracked: { face: string; id: string; label: string; node: HTMLElement }[] = [];
      for (const marker of markers) {
        let entry = nodes.get(marker.id);
        if (!entry) {
          const item: Entry = actions
            ? createActionEntry(actions, marker)
            : { element: doc.createElement("div"), marker };
          const node = item.element;
          try {
            // Penny markers paint their own face; a Kit button keeps the Kit's classes for its
            // focus ring.
            node.classList.add("ada-penny-marker");
            const glyph = doc.createElement("span");
            glyph.className = "ada-penny-glyph";
            const shape = badgeShape(doc);
            // The chip badges in their fixed corners, then the pointer outside the rim over them.
            const repeat = doc.createElement("span");
            repeat.className = "ada-penny-repeat";
            repeat.hidden = true;
            const pointer = badgeShape(doc, "ada-penny-shape ada-penny-pointer");
            turns.set(node, [shape.turn, pointer.turn]);
            badges.set(node, repeat);
            node.replaceChildren(shape.svg, glyph, repeat, pointer.svg);
            layer.append(node);
            if (actions) {
              adaActions(layer).assertBound(node);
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
            marker.id === use?.id
              ? use.label
              : ((marker.identified ? marker.trackedLabel : undefined) ?? markerName(marker));
          if (entry.element.getAttribute("aria-label") !== label) {
            entry.element.setAttribute("aria-label", label);
          }
        }
        entry.marker = marker;
        const node = entry.element;
        writeData("identified", String(marker.identified), node);
        writeData("light", String(style.light), node);
        if (threatDisc(marker)) {
          writeData("threat", marker.symbol, node);
        } else if (node.dataset.threat !== undefined) {
          delete node.dataset.threat;
        }
        const rotation = `rotate(${(markerBearing(player, marker) * 180) / Math.PI})`;
        for (const turn of turns.get(node) ?? []) {
          writeAttribute("transform", rotation, turn);
        }
        const badge = badges.get(node);
        if (badge) {
          writeHidden(!chipBadges(marker).repeat, badge);
        }
        if (marker.identified) {
          writeData("target", marker.id, node);
          writeData("symbol", marker.symbol, node);
        } else if (node.dataset.target !== undefined || node.dataset.symbol !== undefined) {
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
        const label =
          marker.identified || marker.trackedLabel === UNKNOWN_SIGNAL
            ? marker.trackedLabel
            : undefined;
        if (label) {
          writeData("tracked", "true", node);
          // A boss's quest badge keeps its task tint, as on its Map chip.
          const badgeFace = bossSymbol(marker.symbol)
            ? TASK_COLORS[marker.taskCategory ?? "generic"]
            : face;
          tracked.push({ face: badgeFace, id: marker.id, label, node });
        } else if (node.dataset.tracked !== undefined) {
          delete node.dataset.tracked;
        }
        shown.add(marker.id);
      }
      // Each highlight pulses briefly when its objective changes, then holds steady.
      for (const [id, pulse] of pulses) {
        if (style.reducedMotion || !tracked.some((entry) => entry.id === id)) {
          pulse.cancel();
          pulses.delete(id);
        }
      }
      for (const { id, label, node } of tracked) {
        if (previousObjectives.get(id) !== label) {
          pulses.get(id)?.cancel();
          pulses.delete(id);
          const pulse = style.reducedMotion
            ? undefined
            : node.animate?.(
                [{ opacity: 0.55 }, { opacity: 1 }, { opacity: 0.72 }, { opacity: 1 }],
                { duration: 360 },
              );
          if (pulse) {
            pulses.set(id, pulse);
          }
          previousObjectives.set(id, label);
        }
      }
      if (shown.size > 0) {
        for (const id of previousObjectives.keys()) {
          if (!tracked.some((entry) => entry.id === id)) {
            previousObjectives.delete(id);
          }
        }
      }
      const turn = readFrameTurn(layer.ownerDocument.documentElement);
      const measuredAt = `${viewEpoch()}:${turn}`;
      if (measured?.at !== measuredAt) {
        const layerStyle = getComputedStyle(layer);
        const layerBounds = layer.getBoundingClientRect();
        measured = {
          areaLeft: parseFloat(layerStyle.getPropertyValue(VIEW_PROPERTIES.areaLeft)) || 0,
          areaTop: parseFloat(layerStyle.getPropertyValue(VIEW_PROPERTIES.areaTop)) || 0,
          // A layer without a box yet is measured again on the next frame.
          at: layerBounds.width > 0 && layerBounds.height > 0 ? measuredAt : "",
          layerBounds,
          sizes: new Map(),
          unit: readViewUnit(layer),
        };
      }
      const { areaLeft, areaTop, layerBounds, sizes, unit } = measured;
      const dpr = renderScale(Infinity, globalThis.devicePixelRatio);
      const scale = unit * dpr;
      // A shown element at its stylesheet size keeps one size between view changes.
      const frameSize = (key: string, node: HTMLElement, fixed: boolean): Size => {
        const known = fixed && !node.hidden ? sizes.get(key) : undefined;
        if (known) {
          return known;
        }
        const page = node.getBoundingClientRect();
        const { height, width } = pageRectToFrame(turn, page, page);
        const size = { height, width };
        if (fixed && !node.hidden && width > 0 && height > 0) {
          sizes.set(key, size);
        }
        return size;
      };
      // The Kit grid origin is in CSS px; the marker raster takes device px.
      const cssGrid = frameGridOrigin(turn, layerBounds);
      const grid = { x: cssGrid.x * dpr, y: cssGrid.y * dpr };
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
        // A badge is its 28 disc and pointer, drawn to known geometry; a threat disc is measured.
        if (!threatDisc(marker) || !threatSymbol(marker.symbol)) {
          paintSizes.set(marker.id, { height: SIZE, width: SIZE });
          extents.set(
            marker.id,
            chipBadgeExtent(chipBadges(marker), markerBearing(player, marker)),
          );
          continue;
        }
        // Last frame's Use callout sized the disc to its art.
        const body = frameSize(
          `threat:${marker.symbol}`,
          node,
          node.style.width === "" && node.style.height === "",
        );
        const paint = { height: body.height / unit, width: body.width / unit };
        paintSizes.set(marker.id, paint);
        // The measured disc, and its outline on every side.
        const outline = 2 * threatOutlineWidth(marker.symbol);
        extents.set(marker.id, { height: paint.height + outline, width: paint.width + outline });
      }
      const placements = layoutTargetMarkers(
        {
          area,
          artTops: style.artTops,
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
      // A clipped pin can still have visible Use artwork at its own position.
      const calloutMarker = use && markers.find((marker) => marker.id === use.id);
      if (calloutMarker && !placements.some(({ target }) => target === calloutMarker)) {
        placements.push({
          at: {
            x: use.bounds.x + use.bounds.width / 2,
            y: use.bounds.y + paintSizes.get(calloutMarker.id)!.height / 2,
          },
          crowded: false,
          target: calloutMarker,
        });
      }
      const placedIds = new Set(placements.map(({ target }) => target.id));
      for (const marker of markers) {
        const node = nodes.get(marker.id)!.element;
        const hidden = !placedIds.has(marker.id);
        if (node.hidden !== hidden) {
          node.hidden = hidden;
        }
      }
      const setPosition = (id: string, at: Vec): void => {
        const { element: node } = nodes.get(id)!;
        const paint = paintSizes.get(id)!;
        node.style.left = pixels(areaLeft + (at.x - paint.width / 2) * unit);
        node.style.top = pixels(areaTop + (at.y - paint.height / 2) * unit);
      };
      for (const { at, crowded, target } of placements) {
        const { element: node } = nodes.get(target.id)!;
        const callout = target.id === use?.id ? use.bounds : undefined;
        writeData("crowded", String(crowded), node);
        node.toggleAttribute("data-use-callout", callout !== undefined);
        if (callout) {
          node.style.left = pixels(areaLeft + callout.x * unit);
          node.style.top = pixels(areaTop + callout.y * unit);
          node.style.width = pixels(callout.width * unit);
          node.style.height = pixels(callout.height * unit);
        } else {
          node.style.width = "";
          node.style.height = "";
          setPosition(target.id, at);
        }
        style.markerShown?.(target);
      }
      // The label and chip share one action on screen and at the edge.
      const labelled = new Set<string>();
      // Each with its element's top left corner, which its pill is placed from.
      const edgeLabels: (EdgeLabel & { readonly origin: Vec })[] = [];
      const labelSize = (label: string, pill: HTMLElement): Size => {
        const { height, width } = frameSize(`label:${label}`, pill, true);
        return { height: height / unit, width: width / unit };
      };
      for (const entry of tracked) {
        const trackedAt = placements.find(({ target }) => target.id === entry.id);
        if (!trackedAt) {
          continue;
        }
        let parts = trackedLabels.get(entry.id);
        if (!parts) {
          const pill = doc.createElement("span");
          pill.className = "ada-penny-tracked";
          pill.setAttribute("aria-hidden", "true");
          const badge = createTrackedBadge(doc, entry.face, true);
          const text = doc.createElement("span");
          pill.replaceChildren(badge, text);
          parts = { badge, pill, text };
          trackedLabels.set(entry.id, parts);
        }
        const { badge, pill, text } = parts;
        labelled.add(entry.id);
        if (pill.parentElement !== entry.node) {
          entry.node.append(pill);
        }
        badge.style.setProperty("--tracked-face", entry.face);
        if (text.textContent !== entry.label) {
          text.textContent = entry.label;
        }
        if (pill.hidden) {
          pill.hidden = false;
        }
        const { at, target } = trackedAt;
        const paint = paintSizes.get(entry.id)!;
        const callout = use?.id === entry.id ? use.bounds : undefined;
        const inWorld = target.onScreen || callout !== undefined;
        let lowered = false;
        if (inWorld && style.bossRow?.length) {
          const size = labelSize(entry.label, pill);
          const above = callout && !target.identified ? callout : undefined;
          lowered = meetsBossRow(TRACKED.gap, style.bossRow, {
            ...size,
            x: (above ? above.x + above.width / 2 : at.x) - size.width / 2,
            y: (above ? above.y : at.y - paint.height / 2) - TRACKED.gap - size.height,
          });
        }
        if (inWorld && !lowered) {
          writeData("world", "", pill);
          // The button follows Use ink, while the pill stays at the world pin's anchor.
          pill.style.left = callout && target.identified ? pixels((at.x - callout.x) * unit) : "";
          pill.style.top = callout
            ? pixels(
                ((target.identified ? at.y - callout.y - paint.height / 2 : 0) - TRACKED.gap) *
                  unit,
              )
            : "";
          continue;
        }
        if (pill.dataset.world !== undefined) {
          delete pill.dataset.world;
        }
        // An on-screen label that the boss row covers sits beside its marker, as at the top edge.
        const edge = lowered ? "top" : trackedAt.edge;
        if (edge) {
          edgeLabels.push({
            at: callout
              ? { x: callout.x + callout.width / 2, y: callout.y + callout.height / 2 }
              : at,
            edge,
            extent: callout ?? extents.get(entry.id)!,
            id: entry.id,
            origin: callout ?? { x: at.x - paint.width / 2, y: at.y - paint.height / 2 },
            size: labelSize(entry.label, pill),
          });
        }
      }
      const markerBounds =
        style.shield?.length || style.bossRow?.length
          ? placements.map(({ at, target }) => targetMarkerBounds(extents.get(target.id)!, at))
          : undefined;
      const placedLabels = layoutTrackedLabels(
        area,
        TRACKED.gap,
        edgeLabels,
        style.shield,
        markerBounds,
        style.bossRow,
      );
      for (const { id, origin } of edgeLabels) {
        const { pill } = trackedLabels.get(id)!;
        const placed = placedLabels.get(id);
        writeHidden(placed === undefined, pill);
        if (placed) {
          pill.style.left = pixels((placed.x - origin.x) * unit);
          pill.style.top = pixels((placed.y - origin.y) * unit);
        }
      }
      if (use) {
        for (const { at, target } of placements) {
          if (!target.identified || !target.onScreen || target.id === use.id) {
            continue;
          }
          const pill = labelled.has(target.id) ? trackedLabels.get(target.id)?.pill : undefined;
          const box = pill
            ? pageRectToFrame(turn, layerBounds, pill.getBoundingClientRect())
            : undefined;
          const label = box
            ? {
                height: box.height / unit,
                width: box.width / unit,
                x: (box.x - areaLeft) / unit,
                y: (box.y - areaTop) / unit,
              }
            : undefined;
          const next = clearWorldMarkerUse(
            {
              area,
              callout: use.bounds,
              extent: extents.get(target.id)!,
              label,
            },
            at,
          );
          if (next !== at) {
            setPosition(target.id, next);
          }
        }
      }
      for (const [id, { pill }] of trackedLabels) {
        if (!labelled.has(id)) {
          pill.remove();
          trackedLabels.delete(id);
        }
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
