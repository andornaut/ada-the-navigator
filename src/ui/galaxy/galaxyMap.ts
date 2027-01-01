import { admitsShortcutEvent } from "@andornaut/game-kit/runtime/input/shortcutKeys";
import { easeProgress } from "@andornaut/game-kit/runtime/motion";
import { lerp } from "@andornaut/game-kit/runtime/numbers";
import { capTop } from "@andornaut/game-kit/runtime/text/fontFace";
import { foregroundDirection } from "@andornaut/game-kit/runtime/ui/focusKeys";
import { renderScale } from "@andornaut/game-kit/runtime/view/renderScale";
import { bindActionGroupFit } from "@andornaut/game-kit/runtime/web/ui/dom/actionGroup";
import { setButtonRole } from "@andornaut/game-kit/runtime/web/ui/dom/buttonLayout";
import { focusDefault, focusTarget } from "@andornaut/game-kit/runtime/web/ui/dom/focusModality";
import { mountLayout } from "@andornaut/game-kit/runtime/web/ui/dom/layoutTree";

import { type GalaxyMapArt, jetOccluderRegions, jetsInFront } from "../../art/index.ts";
import { GALAXY_COUNT, type RoutePosition } from "../../data/galaxies.ts";
import { SCREEN } from "../../data/screen.ts";
import { TASK_COLORS } from "../../data/taskCategories.ts";
import { uiIconUrl } from "../../data/uiIconUrl.ts";
import { WARP_BEND_FILTER_ID } from "../../data/warpView.ts";
import type { RouteFlight } from "../../model/game/index.ts";
import { createFooterFace, createFooterGroup, fittedFooter, FOOTER_ROW } from "../actionFooter.ts";
import { adaActions, invalidatePressScope } from "../actions/index.ts";
import { ADA_TEXT_BUTTON } from "../buttonPresentation.ts";
import { registerForegroundSurface } from "../foregroundInput.ts";
import {
  actionWarningGlyphStyle,
  cardTitleInkOffset,
  COLOURS,
  COMPACT_VIEWPORT,
  font,
  fromAreaLeft,
  fromAreaTop,
  GALAXY_MAP,
  GALAXY_MAP_ACTIONS,
  GALAXY_MAP_LEGS,
  GALAXY_MAP_MOVE,
  GALAXY_MAP_PANEL,
  GALAXY_MAP_SKY,
  noEntryGlyphStyle,
  pixels,
  type Point,
  restingTangent,
  routeDistance,
  routeHeading,
  routePoint,
  SAFE_MARGIN,
  safeEdge,
  slice,
  SPACING,
  TEXT_BUTTON,
  translucentInk,
  trimmedRouteLeg,
  TYPE,
  UI_FONT_FACE,
  units,
  UNLISTED_COLOURS,
  unlockFlightSeconds,
} from "../layout/index.ts";
import { CARD_SLICE, readViewUnit, VIEW_SCALE_EVENT } from "../layoutDom/index.ts";
import { createMapFrame } from "../mapFrame.ts";
import { FOCUS_STYLE, MODAL_LAYER, TEXT_TOKENS } from "../modal.ts";
import { createStandardCloseAction, mapCloseStyle } from "../modalClose.ts";
import { refuse } from "../refusal.ts";
import { drawShipJets } from "../shipJetCanvas.ts";
import { createShipTailView } from "../shipTailView.ts";
import { setStoryScenePreview } from "../story/index.ts";
import {
  type GalaxyPanelGroup,
  type GalaxyPanelLeaf,
  type GalaxyPanelSchema,
  galaxyPanelTree,
} from "./galaxyPanelTree.ts";

// The galaxy map (art/layout.md "Galaxy selector"), after Chibi's MapScene: the route sky and
// ground, the chart's legs, markers, labels and Ada's ship, the panel for the chosen galaxy, Earth's
// marker and the single destination action (Jump to the selected galaxy or Earth, Stay in the
// galaxy Ada is flying in, or Stay on Earth at boarding). The close X and Escape go one step back.
// The model holds the ship's galaxy, a locked galaxy viewed in the panel and the unlock flight;
// this draws the selected position and animates progression unlocks.

export interface GalaxyMapLabels {
  readonly back?: string;
  readonly close: string;
  /** The Earth panel's text. */
  readonly earthDescription: string;
  /** The Earth panel's kicker. */
  readonly earthKicker: string;
  /** Earth's marker label and panel title. */
  readonly earthTitle: string;
  /** The dialog's accessible name. */
  readonly galaxies: string;
  readonly home: string;
  readonly job: string;
  readonly jump: string;
  /** The destination action on Earth when Ada is away from it. */
  readonly jumpEarth: string;
  /** "Jump to {galaxy}". */
  readonly jumpTo: string;
  readonly locked: string;
  readonly lockedAction: string;
  /** The locked action when a visit home unlocks the galaxy. */
  readonly lockedHomeAction: string;
  /** "Galaxy {number}". */
  readonly number: string;
  /** Beside the number of a galaxy with a project within Ada's Stardust. */
  readonly projectToFund: string;
  readonly quest: string;
  /** Jump's label on the galaxy Ada is flying in, opened in flight. */
  readonly stay: string;
  /** The destination action on Earth at boarding. */
  readonly stayEarth: string;
  /** "Stay in {galaxy}": the destination action on the galaxy Ada is flying in. */
  readonly stayIn: string;
}

/** One route position's galaxy, in route order. */
export interface GalaxyMapEntry {
  readonly flavor: string;
  /** Its marker's main hue (galaxies.json `marker`). */
  readonly hue: string;
  readonly name: string;
  /** Whether only a visit home keeps it locked. */
  readonly opensAfterHome: boolean;
  /** Its preview in its own field, and the locked greyscale; empty where none exists yet. */
  readonly preview: { readonly locked: string; readonly open: string };
  /** Whether Ada can pay for one of its community projects now. */
  readonly projectToFund: boolean;
  readonly unlocked: boolean;
}

export interface GalaxyMapView {
  /** The existing boarding selector is at Earth; an in-flight selector is not. */
  readonly atEarth?: boolean;
  /** The actual flight position, independent of the chart ship that previews selection. */
  readonly currentFlightPosition?: RoutePosition;
  /** Opens with Earth selected (Use's Go home). */
  readonly earthFirst: boolean;
  readonly flight: RouteFlight | null;
  /** Every galaxy, in route order. */
  readonly galaxies: readonly GalaxyMapEntry[];
  /** The route position the panel shows: the ship's, or a locked galaxy viewed. */
  readonly panel: RoutePosition;
  readonly quest?: { readonly id: string; readonly kind: "story" | "job" };
  /** The route position the ship is on. */
  readonly ship: RoutePosition;
  /** Whether Jump reads Stay here: in flight, the panel on the galaxy Ada is flying in. */
  readonly stay: boolean;
}

export type { GalaxyMapArt } from "../../art/index.ts";

export interface GalaxyMapOptions {
  readonly departureWarning?: (earth: boolean) => string;
  readonly labels: GalaxyMapLabels;
  /** The clock the unlock flight starts on, in milliseconds. */
  readonly now: () => number;
  /** X, Back, Escape and Stay return to where the galaxy map opened from. */
  readonly onClose: () => void;
  /** Earth: Ada's room. */
  readonly onEarth: () => void;
  /** The unlock flight ended or was skipped. */
  readonly onFlightEnd: () => void;
  readonly onJump: () => void;
  /** A refused Jump press on a locked galaxy, after the shared refusal feedback. */
  readonly onJumpRefused?: () => void;
  readonly onQuest?: (id: string, restore: () => void) => boolean;
  /** Right (1) and Left (-1). */
  readonly onStep: (delta: 1 | -1) => void;
  /** A tap or focus on a marker. */
  readonly onView: (position: RoutePosition) => void;
  readonly reducedMotion: () => boolean;
}

export function destinationAction(
  labels: Pick<
    GalaxyMapLabels,
    "jumpEarth" | "jumpTo" | "lockedAction" | "lockedHomeAction" | "stayEarth" | "stayIn"
  >,
  earth: boolean,
  view: GalaxyMapView,
): string {
  if (earth) {
    return view.atEarth ? labels.stayEarth : labels.jumpEarth;
  }
  const galaxy = view.galaxies[view.panel - 1]!;
  if (!galaxy.unlocked) {
    return galaxy.opensAfterHome ? labels.lockedHomeAction : labels.lockedAction;
  }
  return (view.stay ? labels.stayIn : labels.jumpTo).replace("{galaxy}", galaxy.name);
}

const { colors, label, marker, path, ship: SHIP } = GALAXY_MAP;
const DEPARTURE_WARNING_ID = "ada-galaxy-departure-warning";
const POSITIONS = Array.from({ length: GALAXY_COUNT }, (_, i) => (i + 1) as RoutePosition);

// The labels stay below the route controls in paint order and outside their hit areas.
const labelCue = (state: string) =>
  [...POSITIONS, "earth"]
    .map(
      (position) =>
        `.ada-controls .ada-route-chart:has(> [data-position="${position}"]${state})` +
        ` > [data-route-label="${position}"]`,
    )
    .join(",\n");
const SELECTED_LABEL = labelCue("[data-selected]");
// The Kit owns the marker press; the chart paints its feedback on the sibling label.
const PRESSED_LABEL = labelCue("[data-ui-pressed]");

// The kicker and name share the heading space. Move them together within the space
// above the first prose line, leaving the preview and the text stack in normal flow.
const routeTitleShift =
  cardTitleInkOffset(capTop(UI_FONT_FACE, TYPE.body)) +
  (GALAXY_MAP_PANEL.rowGap - GALAXY_MAP_PANEL.padding) / 2;

export const GALAXY_MAP_STYLE = `
.ada-controls .ada-warp-filter{
  position:absolute;
  width:0;
  height:0;
  pointer-events:none
}
#game-canvas > canvas[data-route-warp-distorted]{
  /* Phaser centres the canvas from its measured bounds. Keep zoom in the camera. */
  filter:url(#${WARP_BEND_FILTER_ID}) saturate(calc(1 + 0.25 * var(--ada-warp-distortion,0)))
}
.ada-controls .ada-galaxies-frame{
  z-index:${MODAL_LAYER}
}
/* The chart fills the Kit frame's bleeding body, under the close X. */
.ada-controls .ada-route{
  position:absolute;
  inset:0;
  z-index:0;
  overflow:hidden;
  background:${GALAXY_MAP_SKY.top};
  pointer-events:auto
}
${mapCloseStyle(".ada-controls .ada-galaxies-frame .ada-map-card > .ada-close")}
.ada-controls .ada-route-world,
.ada-controls .ada-route-backdrop{
  position:absolute
}
.ada-controls .ada-route-world{
  inset:0
}
.ada-controls .ada-route-backdrop{
  inset:0;
  pointer-events:none
}
.ada-controls .ada-route-sky,
.ada-controls .ada-route-ground{
  position:absolute;
  left:50%;
  translate:-50% 0;
  width:max(100%, ${units(GALAXY_MAP_SKY.sky.width)});
  background:center / 100% 100% no-repeat
}
.ada-controls .ada-route-sky{
  top:0;
  height:max(100%, ${units(GALAXY_MAP_SKY.sky.height)})
}
.ada-controls .ada-route-ground{
  bottom:0;
  height:${units(GALAXY_MAP_SKY.ground.height)}
}
.ada-controls .ada-route-figure{
  position:absolute;
  background:center / 100% 100% no-repeat;
  image-rendering:pixelated
}
/* The available rect preserves the page insets without a surrounding frame. */
.ada-controls .ada-route-rules{
  position:absolute;
  top:${safeEdge("top", SAFE_MARGIN.page)};
  right:${safeEdge("right", SAFE_MARGIN.page)};
  bottom:${safeEdge("bottom", SAFE_MARGIN.page)};
  left:${safeEdge("left", SAFE_MARGIN.page)};
  pointer-events:none
}
/* The chart, in play-view px from the game area's top-left. */
.ada-controls .ada-route-chart{
  position:absolute;
  top:${fromAreaTop(0)};
  left:${fromAreaLeft(0)};
  width:${units(SCREEN.width)};
  height:${units(SCREEN.height)};
  pointer-events:none
}
.ada-controls .ada-route-legs{
  position:absolute;
  inset:0;
  width:100%;
  height:100%
}
.ada-controls .ada-route-marker{
  position:absolute;
  width:${units(GALAXY_MAP.press)};
  height:${units(GALAXY_MAP.press)};
  min-width:${pixels(GALAXY_MAP.press)};
  min-height:${pixels(GALAXY_MAP.press)};
  margin:0;
  padding:0;
  border:0;
  font:inherit;
  color:inherit;
  background:transparent;
  display:grid;
  place-items:center;
  cursor:pointer;
  pointer-events:auto;
  --hue:${colors.grey}
}
.ada-controls .ada-route-marker > span{
  grid-area:1 / 1;
  border-radius:50%;
  box-sizing:border-box
}
.ada-controls .ada-route-backing{
  position:relative;
  width:${units(2 * marker.backing.radius)};
  height:${units(2 * marker.backing.radius)};
  background:${translucentInk(marker.backing.alpha)}
}
.ada-controls .ada-route-marker:focus-visible{
  outline:none;
  box-shadow:none
}
/* Draw keyboard focus around the marker backing. */
.ada-controls .ada-route-marker:focus-visible > .ada-route-backing::after{
  content:"";
  position:absolute;
  inset:0;
  border-radius:inherit;
  pointer-events:none;
  ${FOCUS_STYLE}
}
.ada-controls .ada-route-disc{
  position:relative;
  width:${units(2 * marker.disc)};
  height:${units(2 * marker.disc)};
  border:${units(marker.edge)} solid ${colors.ink};
  background:var(--hue);
  display:grid;
  place-items:center;
  font:${font(TYPE.label)};
  color:${colors.ink};
  transition:background-color ${GALAXY_MAP_MOVE.unlock.fade}s ease-out
}
.ada-controls .ada-route-marker[data-earth] > .ada-route-disc::before{
  content:"";
  position:absolute;
  inset:0;
  border-radius:inherit;
  background:
    radial-gradient(ellipse at 30% 30%,${UNLISTED_COLOURS.earthLand} 0 23%,transparent 25%),
    radial-gradient(ellipse at 70% 65%,${UNLISTED_COLOURS.earthLand} 0 26%,transparent 28%),
    ${UNLISTED_COLOURS.earthOcean}
}
/* Selection switches instantly while the unlocked hue can still fade beneath it. */
.ada-controls .ada-route-marker[data-selected]{
  --route-selection-face:${UNLISTED_COLOURS.mapSelection}
}
.ada-controls .ada-route-marker[data-selected] > .ada-route-backing{
  background:var(--route-selection-face)
}
.ada-controls .ada-route-marker[data-selected] > .ada-route-disc{
  border-color:var(--route-selection-face);
  background-image:linear-gradient(var(--route-selection-face),var(--route-selection-face))
}
.ada-controls .ada-route-pulse{
  position:absolute;
  box-sizing:border-box;
  border-radius:50%;
  border:${units(GALAXY_MAP_MOVE.unlock.pulse.width)} solid var(--hue);
  pointer-events:none
}
.ada-controls .ada-route-label{
  position:absolute;
  box-sizing:border-box;
  height:${units(label.height)};
  padding:0 ${units(label.padding)};
  transform:translateX(-50%);
  border-radius:${units(label.radius)};
  background:${translucentInk(label.alpha)};
  font:${font(TYPE.label)};
  color:${colors.cream};
  white-space:nowrap
}
/* A galaxy with a project Ada can pay for leads its name with the Projects heart. */
.ada-controls .ada-route-label[data-project]::before{
  content:"";
  display:inline-block;
  width:${units(label.heart.size)};
  height:${units(label.heart.size)};
  margin-inline-end:${units(label.heart.gap)};
  vertical-align:${units(-label.heart.drop)};
  background:currentColor;
  -webkit-mask:url('${uiIconUrl("icon-heart")}') center / 100% 100% no-repeat;
  mask:url('${uiIconUrl("icon-heart")}') center / 100% 100% no-repeat;
  forced-color-adjust:none
}
/* The ellipsis has no cap band. Centre its ink within the unchanged pill. */
.ada-controls .ada-route-label[data-locked]{
  line-height:${units(label.height - 2 * label.lockedInkLift + 1)};
  color:${colors.grey}
}
@media ${COMPACT_VIEWPORT}{
  .ada-controls .ada-route-label:not([data-locked]){line-height:${units(label.height + 2)}}
  .ada-controls .ada-route-label[data-locked]{line-height:${units(label.height - 2 * label.lockedInkLift)}}
}
${SELECTED_LABEL}{
  background-color:${colors.cream};
  color:${colors.ink}
}
${PRESSED_LABEL}{
  background-color:${COLOURS.pressedFace};
  color:${TEXT_TOKENS.title}
}
@media (forced-colors:active){
  /* Keep the ink backing, map hue and Earth artwork in forced colours. */
  .ada-controls .ada-route-backing,
  .ada-controls .ada-route-disc{
    forced-color-adjust:none
  }
  .ada-controls .ada-route-marker[data-selected]{
    --route-selection-face:SelectedItem
  }
  .ada-controls .ada-route-marker[data-selected] > .ada-route-disc{
    color:SelectedItemText
  }
  ${SELECTED_LABEL}{
    forced-color-adjust:none;
    background-color:SelectedItem;
    color:SelectedItemText
  }
  ${PRESSED_LABEL}{
    forced-color-adjust:none;
    background-color:ButtonText;
    color:ButtonFace
  }
  /* The focus ring's band alone, without its ink fringes. */
  .ada-controls .ada-route-marker:focus-visible > .ada-route-backing::after{
    outline-color:Highlight;
    box-shadow:none
  }
}
.ada-controls .ada-route-ship{
  position:absolute;
  width:${units(SHIP.size)};
  height:${units(SHIP.size)};
  background:center / 100% 100% no-repeat;
  transition:opacity ${GALAXY_MAP_MOVE.reduced.fade / 1000}s linear
}
/* The panel: a card face 614 by 112 centred on the play view, a gap above the actions. */
.ada-controls .ada-route-panel{
  position:absolute;
  box-sizing:border-box;
  left:${fromAreaLeft((SCREEN.width - GALAXY_MAP_PANEL.width) / 2)};
  bottom:calc(${safeEdge("bottom", SAFE_MARGIN.page)} + ${units(GALAXY_MAP_ACTIONS.height + SPACING.gap)});
  width:${units(GALAXY_MAP_PANEL.width)};
  height:${units(GALAXY_MAP_PANEL.height)};
  padding:${units(GALAXY_MAP_PANEL.padding - CARD_SLICE)};
  display:flex;
  align-items:flex-start;
  gap:${units(
    GALAXY_MAP_PANEL.text.left -
      GALAXY_MAP_PANEL.padding -
      GALAXY_MAP_PANEL.capture.width -
      2 * GALAXY_MAP_PANEL.capture.frame,
  )};
  background:${COLOURS.cardFace};
  border:${slice(CARD_SLICE)} solid ${COLOURS.cardRim};
  border-image:url('/art/ui/sprites/ui-settings-card.png') ${CARD_SLICE} fill / ${slice(CARD_SLICE)} stretch;
  image-rendering:pixelated;
  pointer-events:auto
}
.ada-controls .ada-route-panel .ada-galaxy-shot{
  position:relative;
  overflow:hidden;
  flex:none;
  box-sizing:content-box;
  width:${units(GALAXY_MAP_PANEL.capture.width)};
  height:${units(GALAXY_MAP_PANEL.capture.height)};
  border:${slice(GALAXY_MAP_PANEL.capture.frame)} solid ${GALAXY_MAP_PANEL.capture.frameColor};
  background:${colors.ink} center / 100% 100% no-repeat
}
.ada-controls .ada-route-text{
  flex:none;
  width:${units(GALAXY_MAP_PANEL.text.width)};
  display:flex;
  flex-direction:column;
  gap:${units(GALAXY_MAP_PANEL.rowGap)};
  font:${font(TYPE.body)};
  color:${GALAXY_MAP_PANEL.colors.flavor}
}
.ada-controls .ada-route-text h2{
  margin:0;
  font:${font(TYPE.body)};
  color:${GALAXY_MAP_PANEL.colors.number}
}
.ada-controls .ada-route-text .ada-route-name{
  margin:0;
  font:${font(TYPE.heading)};
  color:${GALAXY_MAP_PANEL.colors.name}
}
.ada-controls .ada-route-text:has(> .ada-route-name + p:not(:empty)) > :is(h2, .ada-route-name){
  position:relative;
  inset-block-start:${units(routeTitleShift)}
}
.ada-controls .ada-route-text p{
  margin:0
}
.ada-controls .ada-route-text[data-locked] .ada-route-name,
.ada-controls .ada-route-text[data-locked] p{
  color:${GALAXY_MAP_PANEL.colors.locked}
}
.ada-controls .ada-route-flight-actions{
  position:absolute;
  left:50%;
  transform:translateX(-50%);
  bottom:${safeEdge("bottom", SAFE_MARGIN.page)};
  display:flex;
  flex-direction:column;
  align-items:center;
  gap:${units(SPACING.gap)};
  width:max-content;
  max-width:${units(GALAXY_MAP_PANEL.width)}
}
.ada-controls .ada-route:has(.ada-route-departure-warning:not([hidden])) .ada-route-panel{
  bottom:calc(${safeEdge("bottom", SAFE_MARGIN.page)} + ${units(
    GALAXY_MAP_ACTIONS.height + 2 * SPACING.gap + TYPE.body.lineHeight,
  )})
}
.ada-controls .ada-route-departure-warning{
  margin:0;
  padding-inline:${units(SPACING.gap)};
  font:${font(TYPE.body)};
  color:${GALAXY_MAP_PANEL.colors.name};
  background:${COLOURS.cardFace}
}
${actionWarningGlyphStyle(TYPE.body.lineHeight, ".ada-controls .ada-route-departure-warning")}
${noEntryGlyphStyle(
  TEXT_BUTTON.label.lineHeight,
  '.ada-controls .ada-route-action[aria-disabled="true"] .ui-control-label',
)}
/* A quantum jump from the map: the panel and the destination action go, then the warp ship covers
   Ada's. */
.ada-controls .ada-route[data-jumping] .ada-route-panel,
.ada-controls .ada-route[data-jumping] .ada-route-action,
.ada-controls .ada-route[data-ship-covered] .ada-route-ship{
  visibility:hidden
}
`;

const LEG_PATHS = GALAXY_MAP_LEGS.map((curve, index) => {
  const { from, length, to } = trimmedRouteLeg(path.trim, curve);
  const radius = curve.radius;
  return {
    d: `M ${from.x} ${from.y} A ${radius} ${radius} 0 0 1 ${to.x} ${to.y}`,
    length,
    start: routeDistance((index + 1) as RoutePosition),
  };
});

/**
 * A route step for an unmodified press of a horizontal key at its physical place (the Kit's
 * foregroundDirection): A, H and Left back, D, L and Right on, else undefined.
 */
function routeStep(event: KeyboardEvent): -1 | 1 | undefined {
  if (!admitsShortcutEvent({}, event)) {
    return undefined;
  }
  const direction = foregroundDirection(event.code);
  return direction === "left" ? -1 : direction === "right" ? 1 : undefined;
}

const SVG = "http://www.w3.org/2000/svg";

function legPath(
  { color, width }: { readonly color: string; readonly width: number },
  { d, length }: (typeof LEG_PATHS)[number],
): SVGPathElement {
  const line = document.createElementNS(SVG, "path");
  line.setAttribute("d", d);
  line.setAttribute("fill", "none");
  line.setAttribute("stroke", color);
  line.setAttribute("stroke-width", String(width));
  line.setAttribute("pathLength", String(length));
  return line;
}

/** The ship's place `distance` along the route: its frame's top-left and its direction. */
function shipPlace(distance: number): { at: Point; tangent: Point } {
  const { point, tangent } = routePoint(distance);
  return {
    at: { x: point.x - SHIP.size / 2, y: point.y - SHIP.lift - SHIP.size / 2 },
    tangent,
  };
}

export function createGalaxyMap(root: HTMLElement, options: GalaxyMapOptions) {
  const actions = adaActions(root);
  const { labels } = options;
  let viewingEarth = false;
  let view: GalaxyMapView | null = null;
  let disposed = false;
  let questCovered = false;
  const bindings: { dispose(): void }[] = [];
  const current = () =>
    !disposed &&
    !questCovered &&
    view !== null &&
    unlock === null &&
    !("jumping" in screen.dataset);
  const selectedQuest = () =>
    view?.stay && !view.atEarth && !view.flight && !viewingEarth && options.onQuest
      ? view.quest
      : undefined;
  const leaveFocus: (() => void)[] = [];
  const screen = document.createElement("div");
  screen.className = "ada-route";
  // The chart is hidden while the map is closed, and the frame root with it.
  screen.hidden = true;
  const closeXAction = createStandardCloseAction(root, "galaxy-close-x", labels.close, {
    current,
    run: () => options.onClose(),
  });
  bindings.push(closeXAction);
  const closeX = closeXAction.element;
  const frame = createMapFrame(document, closeX, {
    dialog: "galaxies",
    frameClassName: "ada-galaxies-frame",
    id: "ada-galaxies",
    label: labels.galaxies,
  });
  const shell = frame.element;
  frame.content.append(screen);
  const world = document.createElement("div");
  world.className = "ada-route-world";
  const backdrop = document.createElement("div");
  backdrop.className = "ada-route-backdrop";
  const sky = document.createElement("div");
  sky.className = "ada-route-sky";
  const rules = document.createElement("div");
  rules.className = "ada-route-rules";
  const ground = document.createElement("div");
  ground.className = "ada-route-ground";
  const chart = document.createElement("div");
  chart.className = "ada-route-chart";
  const legs = document.createElementNS(SVG, "svg");
  legs.classList.add("ada-route-legs");
  legs.setAttribute("viewBox", `0 0 ${SCREEN.width} ${SCREEN.height}`);
  legs.setAttribute("aria-hidden", "true");
  const legGroups = LEG_PATHS.map((leg) => {
    const dashes = legPath(path.locked, leg);
    dashes.setAttribute("stroke-dasharray", `${path.locked.on} ${path.locked.off}`);
    const line = legPath(path.open, leg);
    legs.append(dashes, line);
    return { dashes, line };
  });
  chart.append(legs);
  const markers = POSITIONS.map((position) => {
    const selectGalaxy = () => {
      if (!view || unlock || (!viewingEarth && view.panel === position)) {
        return;
      }
      viewingEarth = false;
      options.onView(position);
      drawPanel();
      drawChart();
    };
    const kit = actions.button({
      appearance: { layout: "caller" },
      content: { kind: "text", label: String(position) },
      getAction: () => (current() ? { activate: () => selectGalaxy() } : null),
      getState: (button) => ({
        availability: button.hidden
          ? { kind: "omitted" }
          : button.disabled
            ? { kind: "disabled" }
            : { kind: "available" },
      }),
    });
    const button = kit.element;
    bindings.push(kit);
    // The chart supplies the marker's face and focus cue.
    button.className = "ada-route-marker";
    button.dataset.position = String(position);
    const centre = GALAXY_MAP.centres[position - 1]!;
    button.style.left = units(centre.x - GALAXY_MAP.press / 2);
    button.style.top = units(centre.y - GALAXY_MAP.press / 2);
    const backing = document.createElement("span");
    backing.className = "ada-route-backing";
    const disc = document.createElement("span");
    disc.className = "ada-route-disc";
    disc.textContent = String(position);
    button.replaceChildren(backing, disc);
    button.addEventListener("focus", selectGalaxy);
    leaveFocus.push(() => button.removeEventListener("focus", selectGalaxy));
    const name = document.createElement("span");
    name.className = "ada-route-label";
    name.dataset.routeLabel = String(position);
    name.style.left = units(centre.x);
    name.style.top = units(centre.y + label.top);
    return { button, name };
  });
  const shipSprite = document.createElement("div");
  shipSprite.className = "ada-route-ship";
  // The plume canvas stays below the hull and rises above it when its jets draw in front.
  const jetCanvas = document.createElement("canvas");
  jetCanvas.setAttribute("aria-hidden", "true");
  Object.assign(jetCanvas.style, {
    height: "100%",
    inset: "0",
    position: "absolute",
    width: "100%",
  });
  const shipHull = document.createElement("div");
  Object.assign(shipHull.style, {
    background: "center / 100% 100% no-repeat",
    inset: "0",
    position: "absolute",
  });
  const tail = createShipTailView(SHIP.size);
  Object.assign(tail.root.style, {
    height: "100%",
    inset: "0",
    pointerEvents: "none",
    position: "absolute",
    width: "100%",
    zIndex: "2",
  });
  shipSprite.append(jetCanvas, shipHull, tail.root);
  let shipFrameUrl = "";
  let drawnHeading = 0;
  const pulse = document.createElement("div");
  pulse.className = "ada-route-pulse";
  pulse.hidden = true;
  chart.append(
    ...markers.map(({ name }) => name),
    pulse,
    ...markers.map(({ button }) => button),
    shipSprite,
  );
  const panel = document.createElement("section");
  panel.className = "ada-route-panel";
  const shot = document.createElement("div");
  shot.className = "ada-galaxy-shot";
  const text = document.createElement("div");
  text.className = "ada-route-text";
  const number = document.createElement("h2");
  const name = document.createElement("p");
  name.className = "ada-route-name";
  const flavor = document.createElement("p");
  // Earth is a Kit button like the galaxy markers, named by its title, with an empty disc.
  const earthKit = actions.button({
    appearance: { layout: "caller" },
    content: { kind: "icon", name: labels.earthTitle },
    getAction: () => (current() ? { activate: () => selectEarth() } : null),
    getState: (button) => ({
      availability: button.hidden
        ? { kind: "omitted" }
        : button.disabled
          ? { kind: "disabled" }
          : { kind: "available" },
    }),
  });
  const earth = earthKit.element;
  bindings.push(earthKit);
  earth.className = "ada-route-marker";
  const earthBacking = document.createElement("span");
  earthBacking.className = "ada-route-backing";
  const earthDisc = document.createElement("span");
  earthDisc.className = "ada-route-disc";
  earth.replaceChildren(earthBacking, earthDisc);
  const focusEarth = () => selectEarth();
  earth.addEventListener("focus", focusEarth);
  leaveFocus.push(() => earth.removeEventListener("focus", focusEarth));
  earth.dataset.position = "earth";
  earth.dataset.earth = "";
  earth.style.left = units(
    (GALAXY_MAP.centres[0]!.x + GALAXY_MAP.centres.at(-1)!.x) / 2 - GALAXY_MAP.press / 2,
  );
  earth.style.top = units(GALAXY_MAP.centres[0]!.y - GALAXY_MAP.press / 2);
  const earthName = markers[0]!.name.cloneNode(true) as HTMLElement;
  earthName.dataset.routeLabel = "earth";
  earthName.textContent = labels.earthTitle;
  earthName.style.left = units((GALAXY_MAP.centres[0]!.x + GALAXY_MAP.centres.at(-1)!.x) / 2);
  chart.append(earth, earthName);
  const jumpAction = actions.button({
    appearance: ADA_TEXT_BUTTON,
    content: { kind: "text", label: labels.jump },
    getAction: () =>
      current()
        ? {
            activate: () => {
              if (viewingEarth) {
                options.onEarth();
              } else if (view?.stay) {
                options.onClose();
              } else {
                options.onJump();
              }
            },
          }
        : null,
    getState: () => ({
      availability: !view
        ? { kind: "omitted" }
        : viewingEarth || view.galaxies[view.panel - 1]?.unlocked
          ? { kind: "available" }
          : { kind: "unavailable", reason: destinationAction(labels, false, view) },
    }),
    onUnavailable: () => {
      refuse(jumpAction.element, reduced());
      options.onJumpRefused?.();
    },
  });
  const jump = jumpAction.element;
  jump.classList.add("ada-route-action");
  setButtonRole("primary", jump);
  bindings.push(jumpAction);
  jump.dataset.action = "galaxy-jump";
  const questAction = actions.button({
    appearance: ADA_TEXT_BUTTON,
    content: { kind: "text", label: labels.quest },
    getAction: () => {
      const quest = selectedQuest();
      return current() && quest ? { activate: () => openQuest(quest.id) } : null;
    },
    getState: () => ({
      availability: selectedQuest() ? { kind: "available" } : { kind: "omitted" },
    }),
  });
  const quest = questAction.element;
  quest.classList.add("ada-route-action");
  setButtonRole("secondary", quest);
  quest.dataset.action = "galaxy-quest";
  bindings.push(questAction);
  const jumpFace = createFooterFace(jump);
  const questFace = createFooterFace(quest);
  function openQuest(id: string): void {
    questCovered = shell.hidden = true;
    const restore = () => {
      questCovered = false;
      if (!disposed && view) {
        shell.hidden = false;
        frame.fit();
        jumpFooter.fit();
        focusTarget(quest.hidden ? jump : quest);
      }
    };
    if (!options.onQuest?.(id, restore)) {
      restore();
    }
  }
  const jumpGroup = createFooterGroup(document);
  const jumpFooter = fittedFooter(
    jumpGroup,
    bindActionGroupFit(
      {
        context: () => FOOTER_ROW,
        events: [VIEW_SCALE_EVENT],
        room: () => GALAXY_MAP_PANEL.width,
        shown: () => screen.isConnected && !shell.hidden,
        width: "row",
        wrap: true,
      },
      jumpGroup,
      () => [
        { element: jumpFace, measure: jump, role: "primary" },
        ...(quest.hidden
          ? []
          : [{ element: questFace, measure: quest, role: "secondary" as const }]),
      ],
    ),
  );
  bindings.push(jumpFooter);
  const flightActions = document.createElement("div");
  flightActions.className = "ada-route-flight-actions";
  const departureWarning = document.createElement("p");
  departureWarning.className = "ada-route-departure-warning";
  departureWarning.setAttribute("id", DEPARTURE_WARNING_ID);
  departureWarning.hidden = true;
  flightActions.append(departureWarning, jumpFooter.element);
  backdrop.append(sky, ground);
  world.append(backdrop, rules, chart);
  screen.append(world);
  const panelGroups: Readonly<Record<GalaxyPanelGroup, HTMLElement>> = {
    footer: flightActions,
    panel,
    screen,
    text,
  };
  const panelLeaves: Readonly<Record<GalaxyPanelLeaf, HTMLElement>> = {
    flavor,
    jump: jumpFace,
    name,
    number,
    quest: questFace,
    shot,
  };

  let art: GalaxyMapArt | null = null;
  // The ship's route distance and optional unlock flight.
  let distance = 0;
  // The unlock under way, and the positions it opens that still draw locked.
  let unlock: { readonly flight: RouteFlight; readonly start: number } | null = null;
  let drawnLocked: ReadonlySet<number> = new Set();
  // The compatibility click from a pointer press that skipped the unlock.
  let skippedPointer: number | null = null;
  let skippedSpace = false;
  let animation = 0;
  let shown = "";

  const reduced = () => options.reducedMotion();

  function drawShip(thrust: boolean, direction?: Point): void {
    const { at, tangent } = shipPlace(distance);
    shipSprite.style.left = units(at.x);
    shipSprite.style.top = units(at.y);
    const heading = routeHeading(direction ?? tangent);
    drawnHeading = heading;
    if (art) {
      const url = art.ship(thrust)[heading] || art.ship(false)[heading] || "";
      if (url !== shipFrameUrl) {
        shipFrameUrl = url;
        shipHull.style.backgroundImage = url ? `url('${url}')` : "none";
      }
    }
    const jets = thrust && !reduced() ? art?.jets?.() : undefined;
    const tailRegions = jetOccluderRegions(
      jets,
      { displayHeight: SHIP.size, displayWidth: SHIP.size, pivot: { x: 0.5, y: 0.5 } },
      heading,
    );
    tail.set(
      shipFrameUrl,
      tailRegions.map((region) =>
        region.map(({ x, y }) => `${SHIP.size / 2 + x},${SHIP.size / 2 + y}`).join(" "),
      ),
    );
    jetCanvas.style.zIndex = jetsInFront(jets, heading) ? "1" : "";
    jetCanvas.hidden = !jets;
    if (jets) {
      const side = Math.max(
        1,
        Math.ceil(SHIP.size * readViewUnit(root) * renderScale(Infinity, window.devicePixelRatio)),
      );
      if (jetCanvas.width !== side || jetCanvas.height !== side) {
        jetCanvas.width = side;
        jetCanvas.height = side;
      }
      const context = jetCanvas.getContext("2d");
      if (context) {
        context.setTransform(side / SHIP.size, 0, 0, side / SHIP.size, 0, 0);
        context.clearRect(0, 0, SHIP.size, SHIP.size);
        drawShipJets(
          context,
          jets,
          {
            displayHeight: SHIP.size,
            displayWidth: SHIP.size,
            pivot: { x: 0.5, y: 0.5 },
          },
          heading,
          { x: SHIP.size / 2, y: SHIP.size / 2 },
        );
      }
    }
  }

  function restShip(position: RoutePosition): void {
    distance = routeDistance(position);
    drawShip(false, restingTangent(position));
  }

  // Each marker, label and leg in its face: a position the unlock has yet to open draws locked,
  // and the unlock draws its own legs on.
  function drawChart(): void {
    if (!view) {
      return;
    }
    for (const [index, { button, name: tag }] of markers.entries()) {
      const position = (index + 1) as RoutePosition;
      const galaxy = view.galaxies[index]!;
      const open = galaxy.unlocked && !drawnLocked.has(position);
      const selected = !unlock && !viewingEarth && position === view.panel;
      const currentUnselected = position === view.currentFlightPosition && !selected;
      const hue = currentUnselected ? TASK_COLORS.story : galaxy.hue;
      button.style.setProperty("--hue", open ? hue : (art?.locked ?? colors.grey));
      tag.textContent = open ? galaxy.name : labels.locked;
      tag.toggleAttribute("data-locked", !open);
      const project = open && galaxy.projectToFund;
      tag.toggleAttribute("data-project", project);
      button.setAttribute(
        "aria-label",
        [
          labels.number.replace("{number}", String(position)),
          open ? galaxy.name : labels.locked,
          ...(project ? [labels.projectToFund] : []),
        ].join(", "),
      );
      button.toggleAttribute("data-selected", selected);
    }
    earth.toggleAttribute("data-selected", viewingEarth);
    for (const [index, group] of legGroups.entries()) {
      const destination = (index + 2) as RoutePosition;
      if (unlock?.flight.opened.includes(destination) && !reduced()) {
        continue;
      }
      const open = view.galaxies[destination - 1]!.unlocked && !drawnLocked.has(destination);
      group.dashes.style.display = open ? "none" : "";
      group.line.style.display = open ? "" : "none";
    }
  }

  function drawDepartureWarning(): void {
    const text =
      current() &&
      !view?.atEarth &&
      (viewingEarth || (!view?.stay && view?.galaxies[view.panel - 1]?.unlocked))
        ? (options.departureWarning?.(viewingEarth) ?? "")
        : "";
    if (departureWarning.textContent === text) {
      return;
    }
    departureWarning.textContent = text;
    departureWarning.hidden = !text;
    if (text) {
      jump.setAttribute("aria-describedby", DEPARTURE_WARNING_ID);
    } else {
      jump.removeAttribute("aria-describedby");
    }
  }

  function drawPanel(): void {
    if (!view) {
      return;
    }
    jumpAction.setContent({ kind: "text", label: destinationAction(labels, viewingEarth, view) });
    jumpAction.refresh();
    drawDepartureWarning();
    jumpFace.hidden = jump.hidden;
    questAction.setContent({
      kind: "text",
      label: selectedQuest()?.kind === "job" ? labels.job : labels.quest,
    });
    questAction.refresh();
    questFace.hidden = quest.hidden;
    jumpFooter.fit();
    if (viewingEarth) {
      number.textContent = labels.earthKicker;
      name.textContent = labels.earthTitle;
      flavor.textContent = labels.earthDescription;
      text.removeAttribute("data-locked");
      screen.setAttribute("aria-label", labels.earthTitle);
      setStoryScenePreview(art?.homeScene, art?.homePreview, shot);
      return;
    }
    const galaxy = view.galaxies[view.panel - 1]!;
    const title = labels.number.replace("{number}", String(view.panel));
    number.textContent =
      galaxy.unlocked && galaxy.projectToFund ? `${title} · ${labels.projectToFund}` : title;
    screen.setAttribute("aria-label", title);
    text.toggleAttribute("data-locked", !galaxy.unlocked);
    name.textContent = galaxy.unlocked ? galaxy.name : labels.locked;
    flavor.textContent = galaxy.unlocked ? galaxy.flavor : labels.locked;
    const preview = galaxy.unlocked ? galaxy.preview.open : galaxy.preview.locked;
    setStoryScenePreview(undefined, preview, shot);
  }

  function stop(): void {
    cancelAnimationFrame(animation);
    animation = 0;
  }

  function frameLoop(now: number): void {
    animation = 0;
    if (!view || !unlock) {
      return;
    }
    stepUnlock(now);
    if (unlock) {
      startLoop();
    }
  }

  function startLoop(): void {
    if (!animation) {
      animation = requestAnimationFrame(frameLoop);
    }
  }

  // The unlock's steps (GALAXY_MAP_MOVE.unlock): the new markers and legs open over 300 ms, a ring
  // pulses on the farthest, then at 400 ms the ship flies there; reduced motion fades the ship
  // out, switches the markers at 150 ms and fades it in at the new galaxy.
  function stepUnlock(now: number): void {
    const { flight, start } = unlock!;
    const elapsed = (now - start) / 1000;
    if (reduced()) {
      const fade = GALAXY_MAP_MOVE.reduced.fade / 1000;
      shipSprite.style.opacity = elapsed < fade ? "0" : "1";
      if (elapsed >= fade && drawnLocked.size > 0) {
        drawnLocked = new Set();
        restShip(flight.to);
        drawChart();
      }
      if (elapsed >= 2 * fade) {
        endFlight();
      }
      return;
    }
    const { depart, fade, pulse: ring } = GALAXY_MAP_MOVE.unlock;
    const from = routeDistance(flight.from);
    const to = routeDistance(flight.to);
    // The new legs draw along the route from the ship's marker.
    const drawn = lerp(from, to, Math.min(1, elapsed / fade));
    for (const [index, { length, start: legStart }] of LEG_PATHS.entries()) {
      if (!flight.opened.includes((index + 2) as RoutePosition)) {
        continue;
      }
      const { dashes, line } = legGroups[index]!;
      if (dashes.style.display === "none") {
        continue;
      }
      const visible = drawn - legStart;
      line.style.display = visible > 0 ? "" : "none";
      if (visible >= length) {
        line.removeAttribute("stroke-dasharray");
      } else if (visible > 0) {
        line.setAttribute("stroke-dasharray", `${visible} ${length}`);
      }
      if (elapsed >= fade) {
        dashes.style.display = "none";
      }
    }
    const p = Math.min(1, elapsed / depart);
    const radius = lerp(ring.from, ring.to, p);
    const centre = GALAXY_MAP.centres[flight.to - 1]!;
    pulse.hidden = p >= 1;
    pulse.style.left = units(centre.x - radius);
    pulse.style.top = units(centre.y - radius);
    pulse.style.width = units(2 * radius);
    pulse.style.height = units(2 * radius);
    pulse.style.opacity = String(ring.alpha * (1 - p));
    if (elapsed < depart) {
      return;
    }
    const seconds = unlockFlightSeconds(Math.abs(to - from));
    const t = (elapsed - depart) / seconds;
    distance = lerp(from, to, easeProgress("sineInOut", t));
    drawShip(true);
    if (t >= 1) {
      endFlight();
    }
  }

  function beginUnlock(flight: RouteFlight): void {
    invalidatePressScope(root);
    unlock = { flight, start: options.now() };
    screen.dataset.flight = "";
    drawDepartureWarning();
    closeX.hidden = true;
    drawnLocked = new Set(flight.opened);
    restShip(flight.from);
    earth.toggleAttribute("data-selected", viewingEarth);
    for (const [index, group] of legGroups.entries()) {
      if (flight.opened.includes((index + 2) as RoutePosition)) {
        group.dashes.style.display = "";
        group.line.style.display = "none";
      }
    }
    drawChart();
    pulse.style.setProperty("--hue", view!.galaxies[flight.to - 1]!.hue);
    // The new markers crossfade to their hues from the next frame.
    if (!reduced()) {
      requestAnimationFrame(() => {
        if (unlock?.flight === flight) {
          drawnLocked = new Set();
          drawChart();
        }
      });
    }
    startLoop();
  }

  // The arrival: the idle frame, selection and panel on the new galaxy, focus on Jump.
  function endFlight(): void {
    if (!unlock) {
      return;
    }
    const { flight } = unlock;
    invalidatePressScope(root);
    unlock = null;
    delete screen.dataset.flight;
    closeX.hidden = false;
    drawnLocked = new Set();
    pulse.hidden = true;
    shipSprite.style.opacity = "1";
    for (const { line } of legGroups) {
      line.removeAttribute("stroke-dasharray");
    }
    restShip(flight.to);
    drawChart();
    options.onFlightEnd();
    drawDepartureWarning();
    panel.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: GALAXY_MAP_MOVE.arrival.panel });
    focusDefault(jump);
  }

  // During the unlock, a tap, key or button press jumps to the arrived state and does nothing
  // else.
  screen.addEventListener(
    "pointerdown",
    (event) => {
      if (unlock) {
        skippedPointer = event.pointerId;
        event.preventDefault();
        event.stopPropagation();
        endFlight();
      } else if (skippedPointer === event.pointerId) {
        skippedPointer = null;
      }
    },
    true,
  );
  screen.addEventListener(
    "keydown",
    (event) => {
      const space = event.key === " ";
      if (space && !event.repeat) {
        skippedSpace = false;
      }
      if (!unlock && !(space && skippedSpace)) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      if (unlock) {
        skippedSpace = space;
        endFlight();
      }
    },
    true,
  );
  screen.addEventListener(
    "keyup",
    (event) => {
      // Space activates on keyup, even though a cancelled keydown can prevent its click.
      if (event.key === " " && skippedSpace) {
        skippedSpace = false;
        event.preventDefault();
        event.stopPropagation();
      }
    },
    true,
  );
  screen.addEventListener(
    "click",
    (event) => {
      if (event.detail !== 0 && event.pointerId === skippedPointer) {
        skippedPointer = null;
        event.preventDefault();
        event.stopPropagation();
      }
    },
    true,
  );

  const selectEarth = () => {
    if (!view || unlock) {
      return;
    }
    viewingEarth = true;
    drawPanel();
    drawChart();
  };
  // The chart owns horizontal route steps and the unlock cutscene's input.
  const ownsChartKey = (event: KeyboardEvent) =>
    event.target instanceof Node &&
    frame.card.contains(event.target) &&
    (unlock !== null || routeStep(event) !== undefined);
  frame.card.addEventListener("keydown", (event) => {
    const step = routeStep(event);
    if (step !== undefined) {
      event.preventDefault();
      viewingEarth = false;
      options.onStep(step);
      drawPanel();
      drawChart();
    }
  });
  const releaseActions = () => {
    for (const binding of bindings) {
      binding.dispose();
    }
    for (const leave of leaveFocus) {
      leave();
    }
  };
  let panelLayout: ReturnType<typeof mountLayout<GalaxyPanelSchema>> | undefined;
  try {
    // The native chart already contains its markers. The footer leaves join the screen at mount.
    actions.assertBound(frame.card);
    actions.assertBound(jump);
    actions.assertBound(quest);
    panelLayout = mountLayout<GalaxyPanelSchema>(
      {
        components: {
          group: {
            create: (name) => ({
              dispose() {},
              element: panelGroups[name],
              // The footer's actions go on the shared footer inside it.
              slots: { content: name === "footer" ? jumpFooter.element : panelGroups[name] },
              update() {},
            }),
            slots: ["content"],
          },
          leaf: {
            create: (name) => ({
              dispose() {},
              element: panelLeaves[name],
              slots: {},
              update() {},
            }),
            slots: [],
          },
        },
        host: frame.content,
      },
      galaxyPanelTree(),
    );
    root.append(shell);
    actions.assertBound(frame.card);
  } catch (error) {
    releaseActions();
    panelLayout?.dispose();
    frame.dispose();
    shell.remove();
    throw error;
  }
  // Keyboard order: the markers in route order, Earth, the footer actions, then the close X.
  // Tab and the arrow keys both step through it; Left and Right stay with the chart.
  const focusOrder = () => [...markers.map(({ button }) => button), earth, jump, quest, closeX];
  const leaveForeground = registerForegroundSurface({
    dismiss: () => ({
      activate: options.onClose,
      available: () => !screen.hidden,
      element: frame.card,
    }),
    preserveKey: ownsChartKey,
    root: frame.card,
    tabTargets: focusOrder,
    targets: focusOrder,
  });
  window.addEventListener("resize", frame.fit);
  window.addEventListener(VIEW_SCALE_EVENT, frame.fit);
  return {
    /** The warp ship now draws over Ada's on an open map, which hides until the map closes. */
    coverShip(): void {
      if (view) {
        screen.dataset.shipCovered = "";
      }
    },
    dispose(): void {
      disposed = true;
      window.removeEventListener("resize", frame.fit);
      window.removeEventListener(VIEW_SCALE_EVENT, frame.fit);
      leaveForeground();
      releaseActions();
      stop();
      panelLayout.dispose();
    },
    isOpen: () => view !== null,
    isVisible: () => !shell.hidden,
    /** A quantum jump begins: the panel and the destination action hide until the map closes. */
    jump(): void {
      invalidatePressScope(root);
      screen.dataset.jumping = "";
      drawDepartureWarning();
      closeX.hidden = true;
    },
    /** The sky, ground, figures and ship frames, once loaded. */
    setArt(next: GalaxyMapArt): void {
      art = next;
      sky.style.backgroundImage = `url('${art.sky}')`;
      ground.style.backgroundImage = `url('${art.ground}')`;
      ground.replaceChildren(
        ...art.figures.map((figure) => {
          const element = document.createElement("div");
          element.className = "ada-route-figure";
          element.style.left = `${(100 * figure.x) / GALAXY_MAP_SKY.sky.width}%`;
          element.style.top = units(figure.y);
          element.style.width = units(figure.width);
          element.style.height = units(figure.height);
          element.style.backgroundImage = `url('${figure.url}')`;
          return element;
        }),
      );
      drawPanel();
      if (view && !unlock) {
        restShip(view.ship);
      }
    },
    show(next: GalaxyMapView | null): void {
      const signature = JSON.stringify(next);
      if (signature === shown) {
        drawDepartureWarning();
        return;
      }
      shown = signature;
      const previous = view;
      if ((previous === null) !== (next === null)) {
        invalidatePressScope(root);
      }
      view = next;
      screen.hidden = view === null;
      shell.hidden = screen.hidden || questCovered;
      frame.fit();
      if (!view) {
        drawDepartureWarning();
        questCovered = false;
        viewingEarth = false;
        skippedPointer = null;
        skippedSpace = false;
        stop();
        unlock = null;
        delete screen.dataset.flight;
        delete screen.dataset.jumping;
        closeX.hidden = false;
        delete screen.dataset.shipCovered;
        drawnLocked = new Set();
        return;
      }
      if (!previous) {
        viewingEarth = view.earthFirst;
      }
      drawPanel();
      if (!previous) {
        if (view.flight) {
          beginUnlock(view.flight);
        } else {
          restShip(view.ship);
          drawChart();
        }
        focusDefault(jump);
        return;
      }
      if (unlock) {
        return;
      }
      if (previous.ship !== view.ship) {
        restShip(view.ship);
      }
      drawChart();
    },
    warpShip() {
      const { at } = shipPlace(distance);
      return {
        heading: drawnHeading,
        size: SHIP.size,
        x: at.x + SHIP.size / 2,
        y: at.y + SHIP.size / 2,
      };
    },
  };
}
