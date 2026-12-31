import { cssHex } from "@andornaut/game-kit/runtime/colour";
import { exceedsSlop } from "@andornaut/game-kit/runtime/input/hold";
import { groupedCount } from "@andornaut/game-kit/runtime/lines";
import type { Rect } from "@andornaut/game-kit/runtime/rect";
import { capTop } from "@andornaut/game-kit/runtime/text/fontFace";
import type { ControlAvailability } from "@andornaut/game-kit/runtime/ui/controlPresentation";
import {
  HIT_RULE,
  hitAround,
  type PressArea,
  pressedArea,
} from "@andornaut/game-kit/runtime/ui/hitAreas";
import { pageRectToFrame, pageToGame } from "@andornaut/game-kit/runtime/view/pagePoint";
import { edgeOffsets } from "@andornaut/game-kit/runtime/view/playView";
import {
  bindActionGroupFit,
  createActionGroup,
  watchRefits,
} from "@andornaut/game-kit/runtime/web/ui/dom/actionGroup";
import type { RootAction } from "@andornaut/game-kit/runtime/web/ui/dom/actionRoot";
import type { ButtonState } from "@andornaut/game-kit/runtime/web/ui/dom/button";
import { setButtonRole } from "@andornaut/game-kit/runtime/web/ui/dom/buttonLayout";
import { focusDefault, focusTarget } from "@andornaut/game-kit/runtime/web/ui/dom/focusModality";
import { createDecodedImageCache } from "@andornaut/game-kit/runtime/web/ui/dom/imageReady";
import { layoutBorderBoxSize } from "@andornaut/game-kit/runtime/web/ui/dom/layoutSize";
import { mountLayout } from "@andornaut/game-kit/runtime/web/ui/dom/layoutTree";
import { clearScroller, markScroller } from "@andornaut/game-kit/runtime/web/ui/dom/scroller";
import { readFrameAxes, readFrameInsets } from "@andornaut/game-kit/runtime/web/view/dom/frameAxes";
import { readFrameTurn } from "@andornaut/game-kit/runtime/web/view/dom/watchFrameTurn";

import JOBS from "../../../public/art/jobs.json" with { type: "json" };
import { DARK_FIELD, readMapArea } from "../../art/index.ts";
import type { LabelKey, Labels } from "../../data/labels.ts";
import { BALANCE, HUD_BUTTON } from "../../data/layout.ts";
import { canAffordMapJump, MAP_JUMP_COST, travelState } from "../../data/mapJump.ts";
import { TASK_COLORS } from "../../data/taskCategories.ts";
import type { Vec } from "../../data/types.ts";
import { jobMapGlyph, uiIconUrl } from "../../data/uiIconUrl.ts";
import {
  type LocalMap,
  type MapPlace,
  type MapPlaceType,
  type MapTrackFace,
  mapTravelTooClose,
  placeType,
  shipHeading,
} from "../../model/index.ts";
import { CURRENT_FLIGHT_TOPOLOGY, wrappedDistance } from "../../model/world/index.ts";
import { createFooterFace, createFooterGroup, fittedFooter, FOOTER_ROW } from "../actionFooter.ts";
import { adaActions, inCurrentView, invalidatePressScope } from "../actions/index.ts";
import { ADA_TEXT_BUTTON } from "../buttonPresentation.ts";
import { registerForegroundSurface } from "../foregroundInput.ts";
import {
  CARD_CLOSE,
  cardTitleInkOffset,
  COLOURS,
  COMPACT_VIEWPORT,
  font,
  HUD_DISC_ICON_CENTER_OFFSET,
  noEntryGlyphStyle,
  SAFE_MARGIN,
  safeEdge,
  slice,
  SPACING,
  translucentInk,
  TYPE,
  UI_FONT_FACE,
  units,
  UNLISTED_COLOURS,
} from "../layout/index.ts";
import { CARD_SLICE, frameBoxIn, readViewUnit, VIEW_SCALE_EVENT } from "../layoutDom/index.ts";
import { createMapFrame, MAP_CLOSE_REACH } from "../mapFrame.ts";
import { FOCUS_STYLE, MODAL_LAYER, TEXT_TOKENS } from "../modal.ts";
import { createStandardCloseAction, mapCloseStyle } from "../modalClose.ts";
import { galaxiesAvailable, mapShowsEmpty } from "../pause.ts";
import { refuse } from "../refusal.ts";
import {
  chipGlyphInkTop,
  chipRect,
  clampView,
  COMPACT_MAP_HEADER_TOP,
  fitRegion,
  innerRegion,
  keepClear,
  keepTrackedIndicatorClear,
  MAP_COLORS,
  MAP_GLYPHS,
  MAP_MINED_OUT_FACE,
  MAP_PANEL,
  MAP_SCREEN,
  MAP_SYMBOL,
  MAP_THREAT_FACE,
  MAP_TOOLS,
  MAP_UNKNOWN_GLYPH,
  type MapTool,
  type MapView,
  mapWorldDiamond,
  openingView,
  panelMaxWidth,
  panView,
  type Point,
  readingOrder,
  recentreView,
  selectedPanelMaxHeight,
  toScreen,
  zoomStepsFromLimits,
  zoomView,
} from "./layout/index.ts";
import {
  type MapChromeGroup,
  type MapChromeLeaf,
  type MapChromeSchema,
  mapChromeTrees,
} from "./mapChromeTree.ts";
import { drawMapCurrents } from "./mapCurrents.ts";
import { drawMapFog as fogOver } from "./mapFog.ts";
import { createMapHeader } from "./mapHeader.ts";
import {
  type MapPanelGroup,
  type MapPanelLeaf,
  type MapPanelSchema,
  mapPanelTree,
} from "./mapPanelTree.ts";
import {
  createMapPresentationRevision,
  createMapRenderQueue,
  mapPresentationContext,
} from "./mapRenderQueue.ts";
import { drawMapSurveyOutline } from "./mapSurveyOutline.ts";
import { HUD_DISC_STATES } from "../weapons.ts";

export { travelState } from "../../data/mapJump.ts";

// The pause menu's full-screen map (art/map.md): the galaxy's field under its fog, a chip per
// discovered place, Ada's arrow, the header, the tool column and the place panel. It takes input
// exclusively while it shows; the Paused card and its dim hide under it.

export interface MapScreenLabels {
  /** The recentre tool's accessible label. */
  readonly centerOnAda: string;
  readonly close: string;
  /** "{distance} km". */
  readonly distance: string;
  readonly flightLog: string;
  readonly job: string;
  /** "Job: {label}", the Job button's accessible name when it links to a job. */
  readonly jobNamed: string;
  /** "Job: {objective}", under the held job's target's type line. */
  readonly jobObjective: string;
  readonly objectives: string;
  readonly quest: string;
  /** "Quest: {label}", the Quest button's accessible name when it links to a quest. */
  readonly questNamed: string;
  readonly track: string;
  readonly map: string;
  /** "{percent}% mapped". */
  readonly galaxies: string;
  readonly mapPercent: string;
  readonly mapSurveyInfo?: string;
  readonly optionalEncounter: string;
  readonly quests: string;
  readonly questsJobs: string;
  readonly previous: string;
  readonly next: string;
  readonly page: string;
  readonly questsStoryHeading?: string;
  readonly questsFriendsHeading?: string;
  readonly questsJobsHeading?: string;
  readonly questFrom?: string;
  readonly questTo?: string;
  readonly questReward?: string;
  readonly questOutcome?: string;
  readonly questLocate?: string;
  readonly questExplore?: string;
  readonly questBack?: string;
  readonly questOtherQuests?: string;
  readonly questProgressLabel?: string;
  readonly questObjective?: string;
  readonly questNextAction?: string;
  readonly questStoryProgress?: string;
  /** The Repeatable mark's word on an activity's Quests row. */
  readonly repeatable?: string;

  readonly questsEmpty: string;
  readonly towTravel: string;
  readonly carryTravel: string;
  readonly travelCost: string;
  readonly travelEmpty: string;
  readonly travelHere: string;
  readonly travelNotEnoughStardust: string;
  readonly travelTooClose: string;
  readonly travelUnavailable: string;
  /** "{type} · {distance}". */
  readonly typeLine: string;
  /** Each place type's name on the type line. */
  readonly types: Readonly<Record<MapPlaceType, string>>;
  readonly zoomIn: string;
  readonly zoomOut: string;
}

/** The map's labels from the player strings. */
export function mapScreenLabels(strings: Labels): MapScreenLabels {
  const label = (key: LabelKey) => strings[key];
  const questLabels = Object.fromEntries(
    (
      [
        "questBack",
        "questOtherQuests",
        "questProgressLabel",
        "questObjective",
        "questNextAction",
        "questStoryProgress",
        "questExplore",
        "questFrom",
        "questLocate",
        "questOutcome",
        "questReward",
        "questTo",
        "questsFriendsHeading",
        "questsJobsHeading",
        "questsStoryHeading",
        "repeatable",
      ] as const
    ).map((key) => [key, strings[key]]),
  );
  return {
    ...questLabels,
    carryTravel: label("carryTravel"),
    centerOnAda: label("mapCenterOnAda"),
    close: label("close"),
    distance: label("mapDistance"),
    flightLog: label("flightLog"),
    galaxies: label("galaxies"),
    job: label("job"),
    jobNamed: label("jobNamed"),
    jobObjective: label("jobObjective"),
    map: label("map"),
    mapPercent: label("mapPercent"),
    ...(strings.mapSurveyInfo ? { mapSurveyInfo: strings.mapSurveyInfo } : {}),
    next: label("next"),
    objectives: label("objectives"),
    optionalEncounter: label("mapOptionalEncounter"),
    page: label("achievementsPage"),
    previous: label("previous"),

    quest: label("quest"),
    questNamed: label("questNamed"),
    quests: label("quests"),
    questsEmpty: label("questsEmpty"),
    questsJobs: label("questsJobs"),
    towTravel: label("towTravel"),
    track: label("track"),
    travelCost: label("stardustAmount").replace("{amount}", String(MAP_JUMP_COST)),
    travelEmpty: label("travelEmpty"),
    travelHere: label("travelHere"),
    travelNotEnoughStardust: label("travelNotEnoughStardust"),
    travelTooClose: label("travelTooClose"),
    travelUnavailable: label("travelUnavailable"),
    typeLine: label("mapTypeLine"),
    types: {
      beacon: label("mapKindBeacon"),
      crystalWeb: label("mapKindCrystalWeb"),
      echoShell: label("mapKindEchoShell"),
      eddy: label("mapKindEddy"),
      geode: label("mapKindGeode"),
      ghostLight: label("mapKindGhostLight"),
      holodisk: label("mapKindHolodisk"),
      iceComet: label("mapKindIceComet"),
      nebula: label("mapKindNebula"),
      oldGate: label("mapKindOldGate"),
      outpost: label("mapKindOutpost"),
      rogueMoon: label("mapKindRogueMoon"),
      seedCloud: label("mapKindSeedCloud"),
      spentMine: label("mapKindSpentMine"),
      starNursery: label("mapKindStarNursery"),
      station: label("mapKindStation"),
      story: label("mapKindStory"),
      sunstone: label("mapKindSunstone"),
      wreck: label("mapKindWreck"),
    },
    zoomIn: label("mapZoomIn"),
    zoomOut: label("mapZoomOut"),
  };
}

/**
 * A threat mark's outline on a dark field (art/galaxies.md "Dark fields"): the hostile station's
 * chip edge here, and its edge marker's and the threat discs' outline in flight.
 */
export const MAP_THREAT_OUTLINE = cssHex(DARK_FIELD.markerOutline);

/** The galaxy's field: its name, background and fog colours, and whether it is light. */
export interface MapField {
  readonly background: string;
  readonly fog: string;
  /** `tint.light`: a hostile station's chip edge is ink there and white on a dark field. */
  readonly light: boolean;
  readonly name: string;
}

export interface MapScreenState {
  readonly field: MapField | null;
  readonly inDanger: boolean;
  /** The held station job's objective, or null without one. */
  readonly job: string | null;
  readonly map: LocalMap;
  readonly stardust: number | null;
  readonly towing: boolean;
  /** A job item is aboard, which refuses Travel here as towing does. */
  readonly carrying: boolean;
}

interface MapScreenOptions {
  readonly shipFrame?: (heading: number) => string | undefined;
  /** Caller-owned dismissal label; standalone maps retain Close. */
  readonly closeLabel?: string;
  /** Quests: the caller opens the shared Quests list (quests/questsScreen.ts) over the map. */
  readonly onPlaceQuest?: (place: MapPlace, id: string, action: "quest" | "job") => void;
  readonly placeTracking?: {
    label(place: MapPlace): string | null;
    toggle(place: MapPlace): void;
  };
  readonly labels: MapScreenLabels;
  readonly onClose: () => void;
  /** Galaxies: the galaxy map; refused in danger, never while towing (pause.ts galaxiesAvailable). */
  readonly onGalaxies: () => void;
  /** A refused Galaxies press, after the shared refusal feedback. */
  readonly onGalaxiesRefused?: () => void;
  readonly onTravel: (destination: string) => void;
  /** A refused Travel here press, after the shared refusal feedback. */
  readonly onTravelRefused?: (destination: string) => void;
  readonly reducedMotion: () => boolean;
}

/** Format a measured world distance, with one million kilometers per half galaxy side. */
export function mapDistance(
  labels: Pick<MapScreenLabels, "distance">,
  units: number,
  worldSide = CURRENT_FLIGHT_TOPOLOGY.side,
): string {
  const km = (units / (worldSide / 2)) * 1_000_000;
  const whole = Math.round(km);
  const value = whole < 1000 ? String(whole) : `${groupedCount(Math.round(km / 1000))}K`;
  return labels.distance.replace("{distance}", value);
}

/**
 * The panel's text block under a place's name: its type line with the distance from Ada, then the
 * held job's line when the place is the job's target. A job's own spot is named by the job and
 * has neither.
 */
export function placeLines(
  labels: Pick<
    MapScreenLabels,
    "distance" | "jobObjective" | "optionalEncounter" | "typeLine" | "types"
  >,
  from: Vec,
  job: string | null,
  worldSide: number,
  place: MapPlace,
): string[] {
  const type = placeType(place);
  if (type === null) {
    return [];
  }
  const distance = mapDistance(labels, wrappedDistance(worldSide, from, place), worldSide);
  // An unidentified place shows its distance alone: its kind stays undisclosed, as its `?` chip.
  if (!place.identified) {
    return [distance];
  }
  const lines = [
    labels.typeLine.replace("{type}", labels.types[type]).replace("{distance}", distance),
  ];
  const cues: string[] = [];
  if (place.job && job !== null) {
    cues.push(labels.jobObjective.replace("{objective}", job));
  }
  if (place.optionalEncounter) {
    cues.push(labels.optionalEncounter.replace("{ship}", place.label));
  }
  if (cues.length) {
    lines.push(cues.join(" · "));
  }
  return lines;
}

/** The panel's height holding the empty note, and the reason below it while one shows: 52 or 80. */
function emptyPanelHeight(reason: boolean): number {
  const { padding, reasonGap } = MAP_PANEL;
  const line = TYPE.body.lineHeight;
  return 2 * padding + line + (reason ? reasonGap + line : 0);
}

/**
 * The expected panel height before layout, with additional rows for actions and a reason.
 * The line count includes the name and is zero for a reason-only panel.
 */
export function panelHeight(reason: boolean, lines = 2, hasActions = false): number {
  const { padding, reasonGap, row, textTop } = MAP_PANEL;
  const reasonLine = reason ? TYPE.body.lineHeight : 0;
  if (lines === 0) {
    return 2 * padding + reasonLine;
  }
  const text = 2 * textTop + lines * TYPE.body.lineHeight;
  const action = hasActions ? SPACING.gap + row : 0;
  return 2 * padding + Math.max(row, text) + action + (reason ? reasonGap + reasonLine : 0);
}

/** The accessible and panel name of a place or marker not yet identified. */
export const UNKNOWN_SIGNAL = "Unknown signal";
/** The repeat badge above the chip and selection ring, including in forced colours. */
export function chipBadgeStyle(selector: string) {
  const { repeat } = MAP_SYMBOL;
  const { offset, size } = repeat;
  return `
${selector}{
  position:absolute;
  left:calc(50% + ${units(offset.x - size / 2)});
  top:calc(50% + ${units(offset.y - size / 2)});
  width:${units(size)};
  height:${units(size)};
  z-index:1;
  background:url('/art/ui/icons/map-repeat-badge.svg') center / 100% 100% no-repeat;
  pointer-events:none
}
@media (forced-colors:active){
  ${selector}{
    forced-color-adjust:none;
    border-radius:50%;
    background:ButtonText;
    box-shadow:inset 0 0 0 ${units(repeat.rim)} ButtonFace
  }
  ${selector}::before{
    content:"";
    position:absolute;
    left:${units((repeat.size - repeat.arrow) / 2)};
    top:${units((repeat.size - repeat.arrow) / 2)};
    width:${units(repeat.arrow)};
    height:${units(repeat.arrow)};
    background:ButtonFace;
    -webkit-mask:url('${uiIconUrl("icon-repeat-12")}') center / 100% 100% no-repeat;
    mask:url('${uiIconUrl("icon-repeat-12")}') center / 100% 100% no-repeat
  }
}`;
}

/** The heart of a friend waiting with a story, in the repeat badge's corner. */
export function heartBadgeStyle(selector: string) {
  const { offset, size } = MAP_SYMBOL.repeat;
  return `
${selector}{
  position:absolute;
  left:calc(50% + ${units(offset.x - size / 2)});
  top:calc(50% + ${units(offset.y - size / 2)});
  width:${units(size)};
  height:${units(size)};
  z-index:1;
  border-radius:50%;
  background:${COLOURS.ink};
  box-shadow:inset 0 0 0 ${units(MAP_SYMBOL.repeat.rim)} ${COLOURS.supporting};
  pointer-events:none
}
${selector}::before{
  content:"";
  position:absolute;
  inset:${units(2 * MAP_SYMBOL.repeat.rim)};
  background:${TASK_COLORS.story};
  -webkit-mask:url('${uiIconUrl("icon-heart")}') center / 100% 100% no-repeat;
  mask:url('${uiIconUrl("icon-heart")}') center / 100% 100% no-repeat
}
@media (forced-colors:active){
  ${selector}{
    forced-color-adjust:none;
    background:ButtonText
  }
  ${selector}::before{
    background:ButtonFace
  }
}`;
}

// The map tools' press area reaches from each disc to its 48 target (HUD_BUTTON).
const HUD_TOOL_REACH = (HUD_BUTTON.target - HUD_BUTTON.disc) / 2;
// Kit's integer action-group ports use half units to keep the 7.5 reach whole.
const MAP_TOOL_SCALE = 2;
const MAP_TOOL_GROUP = {
  face: HUD_BUTTON.disc * MAP_TOOL_SCALE,
  gap: (HUD_BUTTON.gap + 2 * HUD_TOOL_REACH) * MAP_TOOL_SCALE,
  reach: HUD_TOOL_REACH * MAP_TOOL_SCALE,
} as const;
const MAP_TOOL_SIZES = { tool: { face: HUD_BUTTON.disc, icon: HUD_BUTTON.glyph } };

// With a detail line, the padded text fills the chip row. The name ends at the first
// detail's line box. Balance it within that room while leaving the detail lines in place.
const placeTitleShift =
  cardTitleInkOffset(capTop(UI_FONT_FACE, TYPE.body)) - (MAP_PANEL.padding + MAP_PANEL.textTop) / 2;
const placeGlyphTop =
  MAP_PANEL.textTop +
  placeTitleShift +
  capTop(UI_FONT_FACE, TYPE.label) -
  (MAP_SYMBOL.chip - MAP_SYMBOL.glyph) / 2;

export const MAP_SCREEN_STYLE = `
/* The full-screen Map covers the HUD. Its Quests and Galaxies dialogs stack above it. The field
   fills the Kit frame's bleeding body, under the close X. */
.ada-controls .ada-map-frame{
  z-index:${MODAL_LAYER - 2}
}
.ada-controls .ada-map-screen{
  position:absolute;
  inset:0;
  z-index:0;
  overflow:hidden;
  pointer-events:auto;
  touch-action:none;
  background:var(--map-field,${UNLISTED_COLOURS.pageBackground})
}
.ada-controls .ada-map-fog{
  position:absolute;
  inset:0;
  width:100%;
  height:100%;
  pointer-events:none
}
/* Draw order: field, fog, chips, Ada, then the header, tools and panel. Each layer is its own
   stacking context, so a selected chip's raise never reaches above Ada or the chrome. */
.ada-controls .ada-map-places,
.ada-controls .ada-map-ada{
  position:absolute;
  inset:0;
  pointer-events:none
}
.ada-controls .ada-map-places{
  z-index:0
}
.ada-controls .ada-map-ada{
  z-index:1
}
.ada-controls .ada-map-hud-row,
.ada-controls .ada-map-tools,
.ada-controls .ada-map-panel{
  z-index:2
}

/* A place's chip: its face, an ink edge inside it and its ink glyph; the press area is the
   screen's (pressedArea), so the button itself takes no pointer. */
.ada-controls .ada-map-screen .ada-map-place{
  position:absolute;
  box-sizing:border-box;
  width:${units(MAP_SYMBOL.chip)};
  height:${units(MAP_SYMBOL.chip)};
  min-width:0;
  min-height:0;
  margin:0;
  padding:0;
  display:grid;
  place-items:center;
  border:0;
  border-radius:50%;
  background:var(--face);
  --map-chip-edge:inset 0 0 0 ${units(MAP_SYMBOL.edge)} var(--map-place-rim,${MAP_COLORS.ink});
  box-shadow:var(--map-chip-edge);
  font:inherit;
  color:${MAP_COLORS.ink};
  pointer-events:none
}
.ada-controls .ada-map-screen .ada-map-place::before{
  content:"";
  width:${units(MAP_SYMBOL.glyph)};
  height:${units(MAP_SYMBOL.glyph)};
  background:currentColor;
  -webkit-mask:var(--glyph) center / 100% 100% no-repeat;
  mask:var(--glyph) center / 100% 100% no-repeat
}
/* A held activity's own spot has no job type: its orange chip carries no glyph. */
.ada-controls .ada-map-screen .ada-map-place[data-kind="job"]:not([data-job-type])::before{
  content:none
}
${chipBadgeStyle(".ada-controls .ada-map-screen .ada-map-repeat")}
${heartBadgeStyle(".ada-controls .ada-map-screen .ada-map-friend")}
/* The place panel's chip names the place; its badges stay on the map. */
.ada-controls .ada-map-row :is(.ada-map-repeat,.ada-map-friend){
  display:none
}
/* Landmarks draw under their peers. Selection raises one chip inside the places layer. */
.ada-controls .ada-map-screen .ada-map-places .ada-map-place{
  z-index:1
}
.ada-controls .ada-map-screen .ada-map-places .ada-map-place[data-kind="landmark"]{
  z-index:0
}
/* Keyboard focus surrounds the chip in either selection state. */
.ada-controls .ada-map-screen .ada-map-places .ada-map-place:focus-visible{
  outline:none;
  box-shadow:var(--map-chip-edge)
}
.ada-controls .ada-map-screen .ada-map-places .ada-map-place[aria-pressed="true"]{
  z-index:3;
  --map-selection-face:${UNLISTED_COLOURS.mapSelection};
  --map-selection-ink:${MAP_COLORS.ink};
  background:var(--map-selection-face);
  color:var(--map-selection-ink)
}
.ada-controls .ada-map-screen .ada-map-places .ada-map-place[data-ui-pressed]{
  background:${COLOURS.pressedFace};
  color:${COLOURS.white}
}
.ada-controls .ada-map-screen .ada-map-places .ada-map-place:focus-visible::after{
  content:"";
  position:absolute;
  inset:0;
  border-radius:inherit;
  pointer-events:none;
  ${FOCUS_STYLE}
}
/* A hostile station's chip is a threat mark: on a dark field its edge is white, selected or not
   (art/galaxies.md "Dark fields"). */
@media (forced-colors:none){
  .ada-controls .ada-map-screen:not([data-light="true"]) .ada-map-places .ada-map-place[data-symbol="hostileStation"]{
    --map-place-rim:${MAP_THREAT_OUTLINE}
  }
}
@media (forced-colors:active){
  .ada-controls .ada-map-screen button.ada-map-place{
    forced-color-adjust:none;
    --map-place-rim:ButtonText;
    background:ButtonFace;
    color:ButtonText
  }
  .ada-controls .ada-map-screen .ada-map-places button.ada-map-place[aria-pressed="true"]{
    --map-selection-face:SelectedItem;
    --map-selection-ink:SelectedItemText;
    --map-place-rim:SelectedItemText
  }
  .ada-controls .ada-map-screen .ada-map-places .ada-map-place[data-ui-pressed]{
    background:ButtonText;
    color:ButtonFace
  }
  .ada-controls .ada-map-screen .ada-map-places .ada-map-place:focus-visible::after{
    outline-color:Highlight;
    box-shadow:none
  }
  .ada-controls .ada-map-screen .ada-map-tracked[data-selected]{
    forced-color-adjust:none;
    --map-track-selection:SelectedItem
  }
}
.ada-controls .ada-map-screen .ada-map-tracked{
  position:absolute;
  z-index:2;
  width:${units(MAP_SYMBOL.objective.box.width)};
  height:${units(MAP_SYMBOL.objective.box.height)};
  transform:translate(-50%, ${units(-MAP_SYMBOL.objective.box.top)});
  overflow:visible;
  pointer-events:none
}
.ada-controls .ada-map-screen .ada-map-tracked[data-selected]{
  z-index:4
}
.ada-controls .ada-map-screen .ada-map-tracked[data-selected] > path:last-child{
  fill:var(--map-track-selection,${UNLISTED_COLOURS.mapSelection})
}
.ada-controls .ada-map-ada > .ada-map-ship{
  position:absolute;
  width:${units(MAP_SYMBOL.ada.size)};
  height:${units(MAP_SYMBOL.ada.size)};
  overflow:visible
}
.ada-controls .ada-map-ship img{
  width:100%;
  height:100%;
  display:block;
  pointer-events:none;
  filter:drop-shadow(0 0 ${units(MAP_SYMBOL.ada.keyline)} ${MAP_COLORS.ink})
}


/* The shared bottom-right navigation leaves the selected destination on the left; the action
   footer places its buttons. */
.ada-controls .ada-map-navigation{
  position:absolute;
  right:${safeEdge("right", SPACING.pageInset)};
  bottom:${safeEdge("bottom", SPACING.pageInset)};
  pointer-events:auto
}
.ada-controls .ada-map-header{
  position:absolute;
  left:${safeEdge("left", SPACING.pageInset)};
  top:${safeEdge("top", SPACING.pageInset)};
  box-sizing:border-box;
  height:${units(MAP_SCREEN.header.height)};
  display:grid;
  grid-template-rows:${units(MAP_SCREEN.header.rowHeight)} ${units(TYPE.body.lineHeight)};
  padding-bottom:${units(SPACING.gap)};
  border-radius:${units(MAP_SCREEN.header.radius)};
  background:${translucentInk(MAP_SCREEN.header.alpha)};
  pointer-events:none;
  white-space:nowrap;
  z-index:2
}
@media ${COMPACT_VIEWPORT}{
  .ada-controls .ada-map-header{
    padding-top:${units(COMPACT_MAP_HEADER_TOP)};
    padding-bottom:${units(SPACING.gap - COMPACT_MAP_HEADER_TOP)}
  }
}
.ada-controls .ada-map-header-row{
  display:flex;
  align-items:center;
  justify-content:center;
  gap:${units(MAP_SCREEN.header.dividerGap)}
}
.ada-controls .ada-map-galaxy{
  font:${font(TYPE.heading)};
  color:${TEXT_TOKENS.title}
}
.ada-controls .ada-map-galaxy,.ada-controls .ada-map-percent{
  flex:none;
  position:relative
}
.ada-controls .ada-map-ink{display:inline-block;white-space:nowrap}
.ada-controls .ada-map-divider{
  flex:none;
  width:${units(MAP_SCREEN.header.divider.width)};
  height:${units(MAP_SCREEN.header.divider.height)};
  background:${TEXT_TOKENS.supporting}
}
.ada-controls .ada-map-percent{
  font:${font(TYPE.label)};
  color:${MAP_COLORS.cream}
}
.ada-controls .ada-map-pips{
  flex:none;
  display:flex;
  align-items:center;
  gap:${units(MAP_SCREEN.header.pipPitch - MAP_SCREEN.header.pip)}
}
.ada-controls .ada-map-pip{
  box-sizing:border-box;
  width:${units(MAP_SCREEN.header.pip)};
  height:${units(MAP_SCREEN.header.pip)};
  border-radius:50%;
  border:${units(MAP_SCREEN.header.pipRing)} solid ${MAP_COLORS.supporting}
}
.ada-controls .ada-map-pip[data-filled]{
  border-color:${MAP_COLORS.cream};
  background:${MAP_COLORS.cream}
}
.ada-controls .ada-map-survey-info{
  display:flex;
  box-sizing:border-box;
  margin:0;
  padding:0 ${units(MAP_SCREEN.header.padding)};
  font:${font(TYPE.body)};
  color:${TEXT_TOKENS.supporting};
  white-space:nowrap;
  pointer-events:none
}
.ada-controls .ada-map-survey-info[hidden]{display:none}
/* The tool row's box is its press areas: the action group sits the reach inside it, at half units
   so the 7.5 reach stays whole in the group's integer ports. */
.ada-controls .ada-map-tools{
  position:absolute;
  right:var(${MAP_CLOSE_REACH},calc(${safeEdge("right", SPACING.pageInset)} + ${units(CARD_CLOSE.hit.width)}));
  top:${safeEdge("top", SPACING.pageInset)};
  box-sizing:border-box;
  width:${units(MAP_SCREEN.toolRow.width)};
  height:${units(MAP_SCREEN.toolRow.height)};
  padding:${units(HUD_TOOL_REACH)}
}
.ada-controls .ada-map-tool-group{
  --ui-unit:calc(var(--ada-unit,1) / ${MAP_TOOL_SCALE})
}
.ada-controls .ada-map-tool-group > .ada-map-tool{
  --ui-action-length:inherit;
  --ui-unit:var(--ada-unit,1);
  color:${HUD_DISC_STATES.idle.glyph};
  touch-action:manipulation
}
${mapCloseStyle(".ada-controls .ada-map-frame .ada-map-card > .ada-close", HUD_DISC_STATES.idle.face)}
.ada-controls .ada-map-tool-group > .ada-map-tool > .ada-disc{
  background:var(--map-tool-face,${HUD_DISC_STATES.idle.face});
  box-shadow:inset 0 0 0 ${units(HUD_DISC_STATES.idle.edge)} ${MAP_COLORS.ink}
}
/* Kit centres on a whole unit. Retain the glyph's half-unit centring on the disc as a layout
   offset, which paints on the pixel grid. */
.ada-controls .ada-map-tool-group > button.ada-map-tool > .ada-disc > .ui-hud-disc-icon{
  margin-top:${units(HUD_DISC_ICON_CENTER_OFFSET)};
  margin-left:${units(HUD_DISC_ICON_CENTER_OFFSET)};
  opacity:1
}
.ada-controls .ada-map-tool-glyph{
  background:currentColor;
  -webkit-mask:var(--glyph) center / 100% 100% no-repeat;
  mask:var(--glyph) center / 100% 100% no-repeat
}
.ada-controls .ada-map-tool-group > .ada-map-tool[data-ui-pressed]{
  --map-tool-face:${COLOURS.pressedFace};
  color:${TEXT_TOKENS.title}
}
.ada-controls .ada-map-tool-group > .ada-map-tool[data-ui-pressed] > .ada-disc{
  background:var(--map-tool-face);
  color:inherit
}
@media (forced-colors:active){
  .ada-controls .ada-map-tool-group > .ada-map-tool{
    forced-color-adjust:none;
    --map-tool-face:ButtonFace;
    color:ButtonText
  }
  .ada-controls .ada-map-tool-group > .ada-map-tool > .ada-disc,
  .ada-controls .ada-map-tool-group > .ada-map-tool[data-ui-pressed] > .ada-disc{
    forced-color-adjust:none;
    box-shadow:inset 0 0 0 ${units(HUD_BUTTON.edge)} currentColor
  }
  .ada-controls .ada-map-tool-group > .ada-map-tool[data-ui-pressed]{
    --map-tool-face:ButtonText;
    color:ButtonFace
  }
}

/* The place panel hugs its content, capped at the footer's left edge. */
.ada-controls .ada-map-panel{
  position:absolute;
  left:${safeEdge("left", SAFE_MARGIN.page)};
  bottom:${safeEdge("bottom", SAFE_MARGIN.page)};
  box-sizing:border-box;
  width:max-content;
  padding:calc(${units(MAP_PANEL.padding)} - ${slice(CARD_SLICE)});
  display:grid;
  gap:${units(MAP_PANEL.reasonGap)};
  overflow:auto;
  overscroll-behavior:contain;
  touch-action:pan-x pan-y;
  font:${font(TYPE.body)};
  color:${TEXT_TOKENS.supporting};
  background:${COLOURS.cardFace};
  border:${slice(CARD_SLICE)} solid ${COLOURS.cardRim};
  border-image:url('/art/ui/sprites/ui-settings-card.png') ${CARD_SLICE} fill / ${slice(
    CARD_SLICE,
  )} stretch;
  image-rendering:pixelated;
  pointer-events:auto
}
.ada-controls .ada-map-panel[hidden]{
  display:none
}
.ada-controls .ada-map-row{
  display:grid;
  gap:${units(SPACING.gap)}
}
/* The reason-only and empty panels hold no row. */
.ada-controls .ada-map-row[hidden]{
  display:none
}
.ada-controls .ada-map-place-content{
  display:flex;
  align-items:center;
  gap:${units(MAP_PANEL.markGap)};
  min-height:${units(MAP_PANEL.row)};
  min-width:0
}
.ada-controls .ada-map-row .ada-map-place{
  position:relative;
  flex:none
}
.ada-controls .ada-map-place-content:has(.ada-map-detail:not([hidden], :empty)) > .ada-map-place{
  align-self:flex-start;
  margin-block-start:calc(${units(placeGlyphTop)} - var(--ada-chip-glyph-ink-top))
}
.ada-controls .ada-map-text{
  flex:1;
  min-width:0;
  display:grid;
  padding:${units(MAP_PANEL.textTop)} 0
}
.ada-controls .ada-map-text,.ada-controls .ada-map-reason{
  overflow-wrap:anywhere
}
.ada-controls .ada-map-name{
  font:${font(TYPE.label)};
  color:${MAP_COLORS.cream}
}
.ada-controls .ada-map-text:has(> .ada-map-detail:not([hidden], :empty)) > .ada-map-name{
  position:relative;
  inset-block-start:${units(placeTitleShift)}
}
.ada-controls .ada-map-place-actions[hidden]{
  display:none
}
.ada-controls .ada-map-place-actions .ada-button{
  min-width:max-content;
  white-space:nowrap
}
.ada-controls .ada-map-travel-cost{
  display:inline-flex;
  flex:none;
  align-items:center;
  gap:${units(BALANCE.markGap)}
}
.ada-controls .ada-map-travel-cost::before{
  content:"";
  width:${units(BALANCE.icon)};
  height:${units(BALANCE.icon)};
  background:url('${uiIconUrl("icon-stardust-20")}') center / 100% 100% no-repeat
}
.ada-controls .ada-map-reason{
  text-align:left
}
${noEntryGlyphStyle(TYPE.body.lineHeight, ".ada-controls .ada-map-reason > span")}
.ada-controls .ada-map-reason > span:not([data-shown]){
  display:none
}
.ada-controls .ada-map-reason:not(:has([data-shown])){
  display:none
}
.ada-controls .ada-map-empty{
  margin:0;
  text-align:center
}
/* In danger with no places the danger line follows the empty note, centred as it is. */
.ada-controls .ada-map-empty:not([hidden]) ~ .ada-map-reason{
  text-align:center
}
`;

/** The tracked indicator's fill for each track (art/map.md "Symbols"). */
const MAP_TRACK_FACES: Readonly<Record<MapTrackFace, string>> = {
  job: TASK_COLORS.job,
  manual: MAP_COLORS.ink,
  story: TASK_COLORS.story,
};

/**
 * The tracked indicator (art/map.md "Symbols"): one triangle pointing down at the chip, its tip
 * `tip` above the chip centre and its base `length` higher, `half` either side; then, bottom to
 * top on that path, the ink stroke, the lavender rim and the fill in the track's face. The
 * viewBox is the drawing box round the chip centre.
 */
export function trackedIndicatorShape(face: MapTrackFace) {
  const { box, half, ink, length, stroke, tip } = MAP_SYMBOL.objective;
  return {
    layers: [
      { color: MAP_COLORS.ink, fill: "none", width: ink },
      { color: MAP_COLORS.objective, fill: "none", width: stroke },
      { color: "none", fill: MAP_TRACK_FACES[face], width: 0 },
    ],
    path: `M0 ${-tip} L${half} ${-(tip + length)} L${-half} ${-(tip + length)} Z`,
    viewBox: `${-box.width / 2} ${-box.top} ${box.width} ${box.height}`,
  } as const;
}

function trackedIndicator(face: MapTrackFace): SVGSVGElement {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("class", "ada-map-tracked");
  svg.dataset.face = face;
  const shape = trackedIndicatorShape(face);
  svg.setAttribute("viewBox", shape.viewBox);
  svg.setAttribute("aria-hidden", "true");
  for (const { color, fill, width } of shape.layers) {
    const path = document.createElementNS(ns, "path");
    path.setAttribute("d", shape.path);
    path.setAttribute("fill", fill);
    path.setAttribute("stroke", color);
    path.setAttribute("stroke-width", String(width));
    path.setAttribute("stroke-linejoin", "round");
    svg.append(path);
  }
  return svg;
}

/**
 * Decode only requested canonical headings, retaining the last ready frame during loading. A
 * heading whose decode failed is requested again the next time Ada faces it.
 */
export function createMapShipMarker(
  source: (heading: number) => string | undefined,
  decode: (url: string) => Promise<HTMLImageElement> = createDecodedImageCache(document),
) {
  const element = document.createElement("div");
  element.className = "ada-map-ship";
  element.setAttribute("aria-hidden", "true");
  const frames = new Map<number, HTMLImageElement>();
  const pending = new Set<number>();
  let wanted = 0;
  let shown: number | null = null;
  let disposed = false;
  const show = () => {
    const frame = frames.get(wanted);
    if (disposed || !frame || shown === wanted) {
      return;
    }
    element.replaceChildren(frame);
    element.dataset.heading = String(wanted);
    shown = wanted;
  };
  const request = (heading: number) => {
    if (frames.has(heading) || pending.has(heading)) {
      return;
    }
    const url = source(heading);
    if (!url) {
      return;
    }
    pending.add(heading);
    void decode(url).then(
      (frame) => {
        pending.delete(heading);
        if (disposed) {
          return;
        }
        frame.alt = "";
        frame.draggable = false;
        frames.set(heading, frame);
        show();
      },
      () => pending.delete(heading),
    );
  };
  return {
    dispose() {
      disposed = true;
      element.replaceChildren();
    },
    element,
    setFacing(facing: Vec) {
      if (disposed) {
        return;
      }
      wanted = shipHeading(facing);
      request(wanted);
      show();
    },
  };
}

// A place's chip node: its face, glyph, kind and marks.
/**
 * A chip's face: its task tint, the same as its edge marker's (art/map.md "Symbols"), a held job's
 * target or own spot taking the job tint when it has no other, else `generic`; a
 * hostile station's is the threat red.
 */
export function chipFace(
  place: Pick<MapPlace, "job" | "minedOut" | "taskCategory" | "symbol">,
): string {
  if (place.minedOut) {
    return MAP_MINED_OUT_FACE;
  }
  if (place.symbol === "hostileStation") {
    return MAP_THREAT_FACE;
  }
  return TASK_COLORS[place.taskCategory ?? (place.job ? "job" : "generic")];
}

/**
 * A chip's glyph, shared with the target's edge marker: `?` until the place is identified, a held
 * job's own spot its job type's, every other place its symbol's.
 */
export function chipGlyph(
  place: Pick<MapPlace, "identified" | "jobType" | "symbol">,
): string | null {
  if (!place.identified) {
    return MAP_UNKNOWN_GLYPH;
  }
  return place.jobType ? jobMapGlyph(place.jobType) : MAP_GLYPHS[place.symbol];
}

function dressChip(chip: HTMLElement, place: MapPlace): string | null {
  chip.classList.add("ada-map-place");
  chip.dataset.place = place.id;
  chip.dataset.kind = place.kind;
  chip.dataset.symbol = place.symbol;
  chip.style.setProperty("--face", chipFace(place));
  chip.dataset.identified = String(place.identified);
  // A held job's own spot takes its job type's glyph (art/map.md "Symbols").
  const glyph = chipGlyph(place);
  if (place.jobType) {
    chip.dataset.jobType = place.jobType;
  } else {
    delete chip.dataset.jobType;
  }
  if (glyph) {
    chip.style.setProperty("--glyph", `url('${uiIconUrl(glyph)}')`);
  } else {
    chip.style.removeProperty("--glyph");
  }
  chip.toggleAttribute("data-job", place.job);
  if (place.tracked) {
    chip.dataset.tracked = place.tracked;
  } else {
    delete chip.dataset.tracked;
  }
  // An offering place keeps the repeat badge while its activity is offered or active.
  dressChipBadge("ada-map-repeat", place.repeatable === true, chip);
  dressChipBadge("ada-map-friend", place.friend === true, chip);
  return glyph;
}

/** Adds or removes a chip's badge of `className`, a decorative span, as `shown` says. */
function dressChipBadge(className: string, shown: boolean, chip: HTMLElement): void {
  const badge = chip.querySelector(`.${className}`);
  if (shown && !badge) {
    const added = chip.ownerDocument.createElement("span");
    added.className = className;
    added.setAttribute("aria-hidden", "true");
    chip.append(added);
  } else if (!shown && badge) {
    badge.remove();
  }
}

/** A place's name on the map: its label, or the unknown signal's until Ada identifies it. */
export function placeName(place: Pick<MapPlace, "identified" | "label">): string {
  return place.identified ? place.label : UNKNOWN_SIGNAL;
}

// The Map's search area tokens (art/map.md "Search area"), from public/art/jobs.json.
const MAP_AREA = readMapArea(JOBS);

/**
 * The search area of a held job or a friend's story: the 900-unit world circle projected to an
 * ellipse, orange dots over ink dots on the same path, over the fog and under every chip, hidden
 * while it is smaller than the selection ring. Sizes are logical px, `px` canvas px each.
 */
function drawSearchArea(
  context: CanvasRenderingContext2D,
  inner: Parameters<typeof toScreen>[0],
  view: MapView,
  area: NonNullable<LocalMap["searchArea"]>,
  px: number,
): void {
  if (!MAP_AREA) {
    return;
  }
  const rx = area.radius * Math.SQRT2 * view.scale;
  if (rx < MAP_AREA.minRadius) {
    return;
  }
  const at = toScreen(inner, view, area);
  context.save();
  // Round caps on dashes of no length draw dots.
  context.setLineDash([0, MAP_AREA.spacing * px]);
  context.lineCap = "round";
  for (const [width, colour] of [
    [MAP_AREA.ink, MAP_COLORS.ink],
    [MAP_AREA.width, MAP_AREA.colour],
  ] as const) {
    context.lineWidth = width * px;
    context.strokeStyle = colour;
    context.beginPath();
    context.ellipse(at.x * px, at.y * px, rx * px, (rx / 2) * px, 0, 0, Math.PI * 2);
    context.stroke();
  }
  context.restore();
}

function drawSearchAreas(
  context: CanvasRenderingContext2D,
  inner: Parameters<typeof toScreen>[0],
  view: MapView,
  map: Pick<LocalMap, "friendArea" | "searchArea">,
  px: number,
): void {
  for (const area of [map.searchArea, map.friendArea]) {
    if (area) {
      drawSearchArea(context, inner, view, area, px);
    }
  }
}

export function createMapScreen(root: HTMLElement, options: MapScreenOptions) {
  const { labels, placeTracking } = options;
  const actionRoot = adaActions(root);
  const screen = document.createElement("div");
  screen.className = "ada-map-screen";
  // The field is hidden while the map is closed, and the frame root with it.
  screen.hidden = true;
  let disposed = false;
  const closeXAction = createStandardCloseAction(root, "map-close-x", labels.close, {
    current: (button) => !disposed && !screen.hidden && inCurrentView(root, button),
    run: () => options.onClose(),
  });
  const closeX = closeXAction.element;
  const frame = createMapFrame(document, closeX, {
    dialog: "map",
    frameClassName: "ada-map-frame",
    id: "ada-map",
    label: labels.map,
  });
  const shell = frame.element;
  frame.content.append(screen);
  let state: MapScreenState | null = null;
  let selected: string | null = null;
  const places = () => state?.map.places ?? [];
  const selectedPlace = () => places().find(({ id }) => id === selected) ?? null;
  const selectedTask = (action: "quest" | "job") => {
    const place = selectedPlace();
    return options.onPlaceQuest && place?.identified
      ? place.questLinks?.find(({ id }) => id.startsWith(action === "quest" ? "story:" : "job:"))
      : undefined;
  };
  const trackingLabel = (place: MapPlace | null) =>
    place === null ? null : (placeTracking?.label(place) ?? null);
  const travelNow = () => {
    const place = selectedPlace();
    const map = state?.map;
    const tooClose =
      map !== undefined && place?.travel === true && mapTravelTooClose(map, map.player, place);
    const travel = travelState(
      state?.inDanger ?? false,
      state?.towing ?? false,
      state?.carrying ?? false,
      place && { tooClose, travel: place.travel },
    );
    if (travel.offered && travel.reason === null && !canAffordMapJump(state?.stardust ?? null)) {
      return { ...travel, reason: "stardust" as const };
    }
    return travel;
  };
  type ActionDisposer = { dispose(): void };
  const actionBindings = new Set<ActionDisposer>();
  const buttonAvailability = (element: HTMLElement): ControlAvailability =>
    element.matches(":disabled") || element.closest("[hidden], [inert]")
      ? { kind: "omitted" }
      : { kind: "available" };
  const actionCurrent = (element: HTMLElement) =>
    !disposed && !screen.hidden && inCurrentView(root, element);
  const createMapChip = (place: MapPlace) => {
    const { id } = place;
    const kit = actionRoot.button({
      admitNativeClick: (event, button) => {
        // Field gestures are already handled by the root, even if a click lands on a chip.
        if (
          event.detail !== 0 ||
          event.defaultPrevented ||
          !actionCurrent(button) ||
          actionRoot.resolveForeground(button) === null
        ) {
          return false;
        }
        cancelFieldAction();
        return true;
      },
      appearance: { layout: "caller" },
      content: { kind: "icon", name: placeName(place) },
      getAction: (button) =>
        buttonAvailability(button).kind === "available" && actionCurrent(button)
          ? { activate: () => select(id) }
          : null,
      getState: () => ({ toggled: selected === id }),
    });
    return { button: kit.element, dispose: kit.dispose };
  };
  const forgetAction = (binding: ActionDisposer | undefined) => {
    if (binding) {
      binding.dispose();
      actionBindings.delete(binding);
    }
  };
  const chipBindings = new Map<string, ActionDisposer>();
  const fog = document.createElement("canvas");
  fog.className = "ada-map-fog";
  fog.setAttribute("aria-hidden", "true");
  const placesLayer = document.createElement("div");
  placesLayer.className = "ada-map-places";
  const indicators = new Map<string, SVGSVGElement>();
  const adaLayer = document.createElement("div");
  adaLayer.className = "ada-map-ada";
  const shipMarker = createMapShipMarker((heading) => options.shipFrame?.(heading));
  const ada = shipMarker.element;
  adaLayer.append(ada);
  const header = createMapHeader(document, labels);
  // The tools.
  const tools = document.createElement("div");
  tools.className = "ada-map-tools";
  const toolLabels: Record<MapTool, string> = {
    recentre: labels.centerOnAda,
    zoomIn: labels.zoomIn,
    zoomOut: labels.zoomOut,
  };
  const toolActions: Record<MapTool, (button: HTMLButtonElement) => void> = {
    recentre: () => {
      if (view && state) {
        cancelFieldAction();
        const { field, inner } = layout();
        view = recentreView(inner, field, state.map.player, view);
        render();
      }
    },
    zoomIn: (button) => zoom(MAP_SCREEN.zoomStep, fitCentre(), button),
    zoomOut: (button) => zoom(1 / MAP_SCREEN.zoomStep, fitCentre(), button),
  };
  // The tools: Kit HUD discs on a Kit action group, their 48 press areas reaching past the discs.
  const toolGroup = createActionGroup(document, { className: "ada-map-tool-group" });
  tools.append(toolGroup.element);
  const createToolDisc = (id: MapTool, glyph: string) => {
    const icon = document.createElement("span");
    icon.className = "ada-map-tool-glyph";
    icon.style.setProperty("--glyph", `url('${uiIconUrl(glyph)}')`);
    const kit = actionRoot.hudDisc({
      className: "ada-map-tool",
      getAction: (button) =>
        buttonAvailability(button).kind === "available" && actionCurrent(button)
          ? { activate: () => toolActions[id](button) }
          : null,
      getState: (button) => ({
        availability: button.hidden
          ? { kind: "omitted" }
          : button.disabled
            ? { kind: "disabled" }
            : { kind: "available" },
      }),
      icon,
      name: toolLabels[id],
      size: "tool",
      sizes: MAP_TOOL_SIZES,
    });
    const button = kit.element;
    button.dataset.action = `map-${id}`;
    button.dataset.tool = id;
    kit.face.classList.add("ada-disc");
    return { button, dispose: kit.dispose };
  };
  const toolButtons = new Map<MapTool, HTMLButtonElement>();
  for (const { glyph, id } of MAP_TOOLS) {
    const control = createToolDisc(id, glyph);
    actionBindings.add(control);
    toolButtons.set(id, control.button);
  }
  actionBindings.add(toolGroup);
  // The place panel.
  const panel = document.createElement("div");
  panel.className = "ada-map-panel";
  panel.hidden = true;
  const row = document.createElement("div");
  row.className = "ada-map-row";
  const placeContent = document.createElement("div");
  placeContent.className = "ada-map-place-content";
  const panelChip = document.createElement("span");
  panelChip.setAttribute("aria-hidden", "true");
  const text = document.createElement("div");
  text.className = "ada-map-text";
  const name = document.createElement("span");
  name.className = "ada-map-name";
  const detail = [document.createElement("span"), document.createElement("span")];
  for (const line of detail) {
    line.className = "ada-map-detail";
  }
  const reason = document.createElement("div");
  reason.className = "ada-map-reason";
  const reasons = {
    carrying: document.createElement("span"),
    danger: document.createElement("span"),
    nearby: document.createElement("span"),
    stardust: document.createElement("span"),
    towing: document.createElement("span"),
  };
  const travelReasons = {
    carrying: labels.carryTravel,
    danger: labels.travelUnavailable,
    nearby: labels.travelTooClose,
    stardust: labels.travelNotEnoughStardust,
    towing: labels.towTravel,
  };
  const reasonKeys = ["carrying", "danger", "nearby", "stardust", "towing"] as const;
  for (const key of reasonKeys) {
    reasons[key].id = `ada-map-travel-${key}`;
    reasons[key].textContent = travelReasons[key];
  }
  const travelAvailability = (): NonNullable<ButtonState["availability"]> => {
    const { offered, reason } = travelNow();
    if (!offered) {
      return { kind: "omitted" };
    }
    if (reason === "nearby" || !state || !canAffordMapJump(state.stardust)) {
      return { kind: "disabled" };
    }
    return reason === null
      ? { kind: "available" }
      : { kind: "unavailable", reason: travelReasons[reason] };
  };
  const travelAction = actionRoot.button({
    appearance: ADA_TEXT_BUTTON,
    content: { kind: "text", label: labels.travelHere },
    getAction: (button) =>
      actionCurrent(button)
        ? {
            activate: () => {
              const place = selectedPlace();
              if (place) {
                options.onTravel(place.id);
              }
            },
          }
        : null,
    getState: () => ({ availability: travelAvailability() }),
    onUnavailable: () => {
      refuse(travelAction.element, options.reducedMotion());
      const place = selectedPlace();
      if (place) {
        options.onTravelRefused?.(place.id);
      }
    },
  });
  const travel = travelAction.element;
  travel.dataset.action = "map-travel";
  const travelCost = document.createElement("span");
  travelCost.className = "ada-map-travel-cost";
  travelCost.setAttribute("aria-hidden", "true");
  travelCost.textContent = String(MAP_JUMP_COST);
  travel.append(travelCost);
  travel.setAttribute("aria-label", `${labels.travelHere}, ${labels.travelCost}`);
  setButtonRole("secondary", travel);
  actionBindings.add(travelAction);
  const taskAction = (action: "quest" | "job", label: string) => {
    const binding = actionRoot.button({
      appearance: ADA_TEXT_BUTTON,
      content: { kind: "text", label },
      getAction: (button) =>
        actionCurrent(button)
          ? {
              activate: () => {
                const place = selectedPlace();
                const link = selectedTask(action);
                if (place && link) {
                  options.onPlaceQuest?.(place, link.id, action);
                }
              },
            }
          : null,
      getState: () => ({
        availability: { kind: selectedTask(action) ? "available" : "omitted" },
      }),
    });
    binding.element.dataset.action = `map-${action}`;
    binding.element.setAttribute("aria-haspopup", "dialog");
    setButtonRole("secondary", binding.element);
    actionBindings.add(binding);
    return binding;
  };
  const questAction = taskAction("quest", labels.quest);
  const jobAction = taskAction("job", labels.job);
  const quest = questAction.element;
  const job = jobAction.element;
  let shownTrackingLabel: string | null = null;
  const trackAction = actionRoot.button({
    appearance: ADA_TEXT_BUTTON,
    content: { kind: "text", label: labels.track },
    getAction: (button) =>
      actionCurrent(button)
        ? {
            activate: () => {
              const place = selectedPlace();
              if (place && placeTracking) {
                placeTracking.toggle(place);
                if (!disposed && !screen.hidden) {
                  render(true);
                }
              }
            },
          }
        : null,
    getState: () => ({
      availability: { kind: shownTrackingLabel === null ? "omitted" : "available" },
    }),
  });
  const track = trackAction.element;
  track.dataset.action = "map-track";
  setButtonRole("secondary", track);
  actionBindings.add(trackAction);

  // Keep Travel here, Quest, Job and Track on one row. The panel scrolls if the row exceeds its cap.
  const travelFace = createFooterFace(travel);
  const questFace = createFooterFace(quest);
  const jobFace = createFooterFace(job);
  const trackFace = createFooterFace(track);
  const placeGroup = createFooterGroup(document, "ada-map-place-actions");
  const placeFooter = fittedFooter(
    placeGroup,
    bindActionGroupFit(
      {
        context: () => ({ ...FOOTER_ROW, axis: "row" }),
        events: [VIEW_SCALE_EVENT],
        shown: () => !screen.hidden && !panel.hidden && !row.hidden && !actions.hidden,
        width: "row",
      },
      placeGroup,
      () => [
        { element: travelFace, measure: travel, role: "secondary" },
        { element: questFace, measure: quest, role: "secondary" },
        { element: jobFace, measure: job, role: "secondary" },
        { element: trackFace, measure: track, role: "secondary" },
      ],
    ),
  );
  const actions = placeFooter.element;
  const empty = document.createElement("p");
  empty.className = "ada-map-empty";
  empty.textContent = labels.travelEmpty;
  const panelGroups: Readonly<Record<MapPanelGroup, HTMLElement>> = {
    actions,
    panel,
    place: placeContent,
    reason,
    row,
    text,
  };
  const panelLeaves: Readonly<Record<MapPanelLeaf, HTMLElement>> = {
    ...reasons,
    chip: panelChip,
    detail0: detail[0]!,
    detail1: detail[1]!,
    empty,
    job: jobFace,
    name,
    quest: questFace,
    track: trackFace,
    travel: travelFace,
  };
  const panelLayout = mountLayout<MapPanelSchema>(
    {
      components: {
        group: {
          create: (name) => ({
            dispose() {},
            element: panelGroups[name],
            slots: { content: panelGroups[name] },
            update() {},
          }),
          slots: ["content"],
        },
        leaf: {
          create: (name) => ({ dispose() {}, element: panelLeaves[name], slots: {}, update() {} }),
          slots: [],
        },
      },
      host: screen,
    },
    mapPanelTree(),
  );
  // Quests, then Galaxies, on the HUD row; Galaxies opens the galaxy map with no confirm, as for
  // Travel here.
  const navigationAction = (
    id: string,
    label: string,
    role: "primary" | "secondary",
    run: () => void,
  ) => {
    const action = actionRoot.button({
      appearance: ADA_TEXT_BUTTON,
      content: { kind: "text", label },
      getAction: (button) =>
        !disposed &&
        !screen.hidden &&
        !button.closest("[hidden], [inert]") &&
        inCurrentView(root, button)
          ? { activate: run }
          : null,
      getState: (button) => ({
        availability: button.disabled ? { kind: "disabled" } : { kind: "available" },
      }),
    });
    const button = action.element;
    button.dataset.action = id;
    setButtonRole(role, button);
    actionBindings.add(action);
    return button;
  };
  const galaxiesAction = actionRoot.button({
    appearance: ADA_TEXT_BUTTON,
    content: { kind: "text", label: labels.galaxies },
    getAction: (button) =>
      actionCurrent(button) ? { activate: () => options.onGalaxies() } : null,
    getState: () => ({
      availability: galaxiesAvailable(state?.inDanger ?? false)
        ? { kind: "available" }
        : { kind: "unavailable", reason: labels.travelUnavailable },
    }),
    onUnavailable: () => {
      refuse(galaxiesAction.element, options.reducedMotion());
      options.onGalaxiesRefused?.();
    },
  });
  const galaxies = galaxiesAction.element;
  setButtonRole("secondary", galaxies);
  actionBindings.add(galaxiesAction);
  galaxies.dataset.action = "map-galaxies";
  galaxies.setAttribute("aria-haspopup", "dialog");
  const closeButton = navigationAction(
    "map-close",
    options.closeLabel ?? labels.close,
    "primary",
    () => options.onClose(),
  );
  // Galaxies and the primary Close on the shared action footer.
  const navigationFaces = [galaxies, closeButton].map(createFooterFace);
  const navigationGroup = createFooterGroup(document, "ada-map-hud-row ada-map-navigation");
  const navigationFooter = fittedFooter(
    navigationGroup,
    bindActionGroupFit(
      {
        context: () => FOOTER_ROW,
        events: [VIEW_SCALE_EVENT],
        room: "padding",
        shown: () => !screen.hidden,
        width: "row",
      },
      navigationGroup,
      () => [
        { element: navigationFaces[0]!, measure: galaxies, role: "secondary" },
        { element: navigationFaces[1]!, measure: closeButton, role: "primary" },
      ],
    ),
  );
  const hudRow = navigationFooter.element;
  actionBindings.add(closeXAction);
  const chromeGroups: Readonly<Record<MapChromeGroup, HTMLElement>> = {
    header: header.element,
    headerRow: header.row,
    navigation: hudRow,
    tools,
  };
  // The tool discs are the Kit action group's direct children.
  const chromeSlots: Readonly<Record<MapChromeGroup, HTMLElement>> = {
    ...chromeGroups,
    tools: toolGroup.element,
  };
  const chromeLeaves: Readonly<Record<MapChromeLeaf, HTMLElement>> = {
    close: navigationFaces[1]!,
    galaxies: navigationFaces[0]!,
    ...header.leaves,
    recentre: toolButtons.get("recentre")!,
    zoomIn: toolButtons.get("zoomIn")!,
    zoomOut: toolButtons.get("zoomOut")!,
  };
  const chromeLayouts = mapChromeTrees(MAP_TOOLS.map(({ id }) => id)).map((tree) =>
    mountLayout<MapChromeSchema>(
      {
        components: {
          group: {
            create: (name) => ({
              dispose() {},
              element: chromeGroups[name],
              slots: { content: chromeSlots[name] },
              update() {},
            }),
            slots: ["content"],
          },
          leaf: {
            create: (name) => ({
              dispose() {},
              element: chromeLeaves[name],
              slots: {},
              update() {},
            }),
            slots: [],
          },
        },
        host: screen,
      },
      tree,
    ),
  );
  screen.append(fog, placesLayer, adaLayer, header.element, hudRow, tools, panel);
  toolGroup.arrange(
    {
      axis: "row",
      gap: { name: "map-tools", row: MAP_TOOL_GROUP.gap, stack: MAP_TOOL_GROUP.gap },
      press: { margin: MAP_TOOL_GROUP.reach },
      width: MAP_TOOLS.length * MAP_TOOL_GROUP.face + (MAP_TOOLS.length - 1) * MAP_TOOL_GROUP.gap,
    },
    [...toolButtons.values()].map((element) => ({
      element,
      role: "secondary",
      size: { height: MAP_TOOL_GROUP.face, width: MAP_TOOL_GROUP.face },
    })),
  );

  let view: MapView | null = null;
  const chips = new Map<string, HTMLButtonElement>();
  let order = "";

  // The logical view and insets the screen lays out against.
  const layout = () => {
    const unit = readViewUnit(screen);
    const offsets = edgeOffsets(readFrameInsets(screen.ownerDocument));
    const inset = (side: "bottom" | "left" | "right" | "top") => offsets[side] / unit;
    const insets = {
      bottom: inset("bottom"),
      left: inset("left"),
      right: inset("right"),
      top: inset("top"),
    };
    const size = {
      height: screen.clientHeight / unit,
      width: screen.clientWidth / unit,
    };
    const fit = fitRegion(insets, size);
    // The field draws on the whole screen, so the view's edge is the screen's.
    const field = { height: size.height, width: size.width, x: 0, y: 0 };
    return { field, fit, inner: innerRegion(fit), insets, size, unit };
  };
  // The square flight wraps the galaxy into, which bounds the view.
  const worldSide = () => state?.map.worldSide ?? CURRENT_FLIGHT_TOPOLOGY.side;
  const detailLines = (place: MapPlace) => {
    if (!state) {
      return [];
    }
    return placeLines(labels, state.map.player, state.job, worldSide(), place);
  };
  // The panel shows for a selected place, with nothing mapped, or for a reason alone.
  const panelShown = () =>
    selectedPlace() !== null || mapShowsEmpty(places()) || travelNow().reason !== null;
  // The panel's top, while it shows: the page safe rect's bottom less its height, as rendered
  // once its text is in, so a wrapped name or Job line counts; panelHeight before it lays out.
  const panelTop = (
    size: { height: number },
    insets: { bottom: number },
    unit: number,
  ): number | null => {
    if (!panelShown()) {
      return null;
    }
    const bottom = size.height - Math.max(SAFE_MARGIN.page, insets.bottom);
    if (!panel.hidden) {
      const measured = frameBoxIn(readFrameAxes(screen.ownerDocument), screen, panel);
      if (measured.height > 0) {
        return measured.y / unit;
      }
    }
    const place = selectedPlace();
    const { offered, reason: refusal } = travelNow();
    const reason = refusal !== null;
    if (!place && mapShowsEmpty(places())) {
      return bottom - emptyPanelHeight(reason);
    }
    return (
      bottom -
      panelHeight(
        reason,
        place ? 1 + detailLines(place).length : 0,
        offered ||
          Boolean(selectedTask("quest") || selectedTask("job")) ||
          shownTrackingLabel !== null,
      )
    );
  };

  const fitTrackedCue = (
    { field, fit, inner, insets, size, unit }: ReturnType<typeof layout>,
    current: MapView,
    focus: MapPlace | null,
  ): MapView => {
    const tracked = places().find((place) => place.tracked);
    if (!tracked) {
      return current;
    }
    const measured = frameBoxIn(readFrameAxes(screen.ownerDocument), screen, header.element);
    return keepTrackedIndicatorClear(
      {
        field,
        fit,
        header: {
          height: measured.height / unit,
          width: measured.width / unit,
          x: measured.x / unit,
          y: measured.y / unit,
        },
        inner,
        panelTop: panelTop(size, insets, unit),
      },
      tracked,
      current,
      focus,
    );
  };

  const drawFog = (
    inner: Rect,
    unit: number,
    current: MapView,
    steps: ReturnType<typeof zoomStepsFromLimits>,
  ) => {
    const map = state?.map;
    const context = fog.getContext("2d");
    const width = Math.round(screen.clientWidth * devicePixelRatio);
    const height = Math.round(screen.clientHeight * devicePixelRatio);
    if (fog.width !== width || fog.height !== height) {
      fog.width = width;
      fog.height = height;
    }
    if (!context || !map) {
      return;
    }
    context.clearRect(0, 0, width, height);
    const px = unit * devicePixelRatio;
    // No explored record: the plain field and no fog.
    if (map.explored.length > 0 && state?.field) {
      fogOver(context, inner, current, map, px, state.field.fog, width, height);
      drawMapCurrents(context, inner, current, steps, map, px);
    }
    drawMapSurveyOutline(context, inner, current, px);
    drawSearchAreas(context, inner, current, map, px);
    // The field is the CSS background. Cover only the canvas outside the playable diamond,
    // after the fog and its reveals, while leaving the separate map content and chrome above it.
    const [top, ...tips] = mapWorldDiamond(inner, current);
    context.save();
    context.fillStyle = UNLISTED_COLOURS.mapOuterBackground;
    context.beginPath();
    context.rect(0, 0, width, height);
    context.moveTo(top.x * px, top.y * px);
    for (const tip of tips) {
      context.lineTo(tip.x * px, tip.y * px);
    }
    context.closePath();
    context.fill("evenodd");
    context.restore();
  };

  const presentation = createMapPresentationRevision();
  const addChips = (nextPlaces: readonly MapPlace[]) => {
    const pending = new Map<
      string,
      { readonly binding: ActionDisposer; readonly chip: HTMLButtonElement }
    >();
    try {
      for (const place of nextPlaces) {
        const { id } = place;
        if (chips.has(id) || pending.has(id)) {
          continue;
        }
        const { button: chip, dispose } = createMapChip(place);
        const binding = { dispose };
        // Ada supplies the entire face. The glyph is a pseudo-element; the Kit's classes stay for
        // its focus ring.
        chip.classList.add("ada-map-place");
        chip.replaceChildren();
        actionBindings.add(binding);
        pending.set(id, { binding, chip });
        actionRoot.assertBound(chip);
        chip.addEventListener("focus", () => {
          if (view && state) {
            const target = places().find((entry) => entry.id === id);
            const geometry = layout();
            const { field, fit, inner, insets, size, unit } = geometry;
            if (target) {
              const fitted = keepClear(
                fit,
                inner,
                field,
                panelTop(size, insets, unit),
                target,
                view,
              );
              view = fitTrackedCue(geometry, fitted, target);
              render();
            }
          }
        });
      }
      if (pending.size === 0) {
        return;
      }
      placesLayer.append(...[...pending.values()].map(({ chip }) => chip));
      for (const { chip } of pending.values()) {
        actionRoot.assertBound(chip);
      }
    } catch (error) {
      for (const { binding, chip } of pending.values()) {
        forgetAction(binding);
        chip.remove();
      }
      throw error;
    }
    for (const [id, { binding, chip }] of pending) {
      chipBindings.set(id, binding);
      chips.set(id, chip);
    }
  };
  const renderQueue = createMapRenderQueue(window, () => render(false, "projection"));
  const render = (refitSelection = false, mode: "full" | "projection" = "full") => {
    renderQueue.cancel();
    if (!state || screen.hidden) {
      return;
    }
    const geometry = layout();
    const { field, fit, inner, insets, size, unit } = geometry;
    const opening = view === null;
    view ??= openingView(inner, field, worldSide(), places(), state.map.player);
    if (mode === "full") {
      screen.style.setProperty("--map-field", state.field?.background ?? "");
      screen.dataset.light = String(state.field?.light === true);
      header.paint(
        { insets, size, unit },
        { mapped: state.map.mapped, name: state.field?.name ?? "", surveyed: state.map.surveyed },
      );
    }
    const refittedPlace = refitSelection ? selectedPlace() : null;
    if (refittedPlace) {
      dressPanel();
      view = keepClear(fit, inner, field, panelTop(size, insets, unit), refittedPlace, view);
    }
    if (opening || refittedPlace) {
      view = fitTrackedCue(geometry, view, refittedPlace);
    }
    const current = view;
    // Chips, kept by id and placed in reading order so Tab follows it.
    const shown = places().map((place) => ({
      place,
      ...toScreen(inner, current, place),
    }));
    // Pan and zoom only translate and scale the canonical projection. The chip content, the
    // panel and the top-to-bottom order stay the same until a state, selection or layout change.
    if (mode === "full") {
      const ids = new Set(shown.map(({ place }) => place.id));
      for (const [id, chip] of chips) {
        if (!ids.has(id)) {
          if (fieldAction?.target === chip) {
            cancelFieldAction();
          }
          forgetAction(chipBindings.get(id));
          chipBindings.delete(id);
          chip.remove();
          chips.delete(id);
          indicators.get(id)?.remove();
          indicators.delete(id);
        }
      }
      for (const { place } of shown) {
        const chip = chips.get(place.id)!;
        dressChip(chip, place);
        chip.setAttribute("aria-label", placeName(place));
        chip.setAttribute("aria-pressed", String(place.id === selected));
        let indicator = indicators.get(place.id);
        if (!place.tracked) {
          indicator?.remove();
          indicators.delete(place.id);
          continue;
        }
        if (indicator?.dataset.face !== place.tracked) {
          indicator?.remove();
          indicator = trackedIndicator(place.tracked);
          indicator.dataset.place = place.id;
          indicators.set(place.id, indicator);
          placesLayer.append(indicator);
        }
        indicator.toggleAttribute("data-selected", place.id === selected);
      }
      const reading = readingOrder(shown).map(({ place }) => place.id);
      if (reading.join("\n") !== order) {
        order = reading.join("\n");
        // Keep a focused chip attached even where the browser only supports insertBefore.
        const focused = placesLayer.ownerDocument.activeElement;
        const ordered = [...reading.map((id) => chips.get(id)!), ...indicators.values()];
        let next: Element | null = null;
        for (const child of ordered.reverse()) {
          if (child !== focused && child.nextElementSibling !== next) {
            if (placesLayer.moveBefore) {
              placesLayer.moveBefore(child, next);
            } else {
              placesLayer.insertBefore(child, next);
            }
          }
          next = child;
        }
      }
    }
    for (const { place, x, y } of shown) {
      const chip = chips.get(place.id)!;
      chip.style.left = units(x - MAP_SYMBOL.chip / 2);
      chip.style.top = units(y - MAP_SYMBOL.chip / 2);
      const indicator = indicators.get(place.id);
      if (indicator) {
        indicator.style.left = units(x);
        indicator.style.top = units(y);
      }
    }
    // Ada.
    const at = toScreen(inner, current, state.map.player);
    ada.style.left = units(at.x - MAP_SYMBOL.ada.size / 2);
    ada.style.top = units(at.y - MAP_SYMBOL.ada.size / 2);
    shipMarker.setFacing(state.map.facing);
    if (mode === "full" && !refittedPlace) {
      dressPanel();
    }
    drawFog(inner, unit, current, zoomStepsFromLimits(inner, field, current));
  };

  // Constrain the selected panel before its top is measured for keep-clear.
  const dressPanel = () => {
    const { fit, insets, size } = layout();
    navigationFooter.fit();
    const navigation = layoutBorderBoxSize(hudRow).width / readViewUnit(hudRow);
    const sideBySide = panelMaxWidth(insets, size, navigation || undefined);
    const place = selectedPlace();
    const travelling = travelNow();
    const bottom = size.height - Math.max(SAFE_MARGIN.page, insets.bottom);
    panel.style.maxWidth = units(sideBySide);
    panel.style.maxHeight = place ? units(selectedPanelMaxHeight(fit, bottom)) : "";
    panel.hidden = !panelShown();
    row.hidden = place === null;
    empty.hidden = place !== null || !mapShowsEmpty(places());
    if (place) {
      const glyph = dressChip(panelChip, place);
      panelChip.style.setProperty("--ada-chip-glyph-ink-top", units(chipGlyphInkTop(glyph ?? "")));
      if (name.textContent !== placeName(place)) {
        name.textContent = placeName(place);
      }
      const lines = detailLines(place);
      detail.forEach((line, index) => {
        line.textContent = lines[index] ?? "";
        line.hidden = lines[index] === undefined;
      });
    }
    travelAction.refresh();
    const storyLink = selectedTask("quest");
    const jobLink = selectedTask("job");
    const trackLabel = trackingLabel(place);
    if (trackLabel !== null && trackLabel !== shownTrackingLabel) {
      trackAction.setContent({ kind: "text", label: trackLabel });
    }
    shownTrackingLabel = trackLabel;
    actions.hidden = !travelling.offered && !storyLink && !jobLink && trackLabel === null;
    quest.setAttribute(
      "aria-label",
      storyLink ? labels.questNamed.replace("{label}", storyLink.label) : labels.quest,
    );
    job.setAttribute(
      "aria-label",
      jobLink ? labels.jobNamed.replace("{label}", jobLink.label) : labels.job,
    );
    questAction.refresh();
    jobAction.refresh();
    trackAction.refresh();
    travelFace.hidden = travel.hidden;
    questFace.hidden = quest.hidden;
    jobFace.hidden = job.hidden;
    trackFace.hidden = track.hidden;
    placeFooter.fit();
    for (const key of reasonKeys) {
      reasons[key].toggleAttribute("data-shown", travelling.reason === key);
    }
    if (travelling.offered && travelling.reason !== null) {
      travel.setAttribute("aria-describedby", reasons[travelling.reason].id);
    } else {
      travel.removeAttribute("aria-describedby");
    }
    galaxiesAction.refresh();
    // The Kit marks the panel while it scrolls (markScroller), a tab stop while it holds no shown
    // action; a scrolling panel is a region named for its place.
    let scrolls = false;
    if (place) {
      scrolls = markScroller({}, panel);
    } else {
      clearScroller(panel);
    }
    if (place && scrolls) {
      panel.setAttribute("role", "region");
      panel.setAttribute("aria-label", placeName(place));
    } else {
      panel.removeAttribute("role");
      panel.removeAttribute("aria-label");
    }
  };

  // Selecting pans the chip clear of the panel at once; an empty press clears the selection.
  const select = (id: string | null) => {
    if (selected !== id) {
      panel.scrollLeft = 0;
      panel.scrollTop = 0;
    }
    selected = id;
    render(view !== null);
  };

  const zoom = (factor: number, anchor: Point, button?: HTMLButtonElement) => {
    cancelFieldAction();
    if (!view) {
      return;
    }
    const { field, inner } = layout();
    const zoomed = zoomView(inner, field, factor, anchor, view);
    if (zoomed.refused) {
      if (button) {
        refuse(button, options.reducedMotion());
      }
      return;
    }
    view = zoomed.view;
    renderQueue.schedule();
  };
  const fitCentre = (): Point => {
    const { fit } = layout();
    return { x: fit.x + fit.width / 2, y: fit.y + fit.height / 2 };
  };
  const goTo = (place: MapPlace) => {
    cancelFieldAction();
    if (view) {
      const { field, inner } = layout();
      view = recentreView(inner, field, place, view);
    }
    select(place.id);
    const chip = chips.get(place.id);
    if (chip) {
      focusTarget(chip);
    }
  };
  // The shared root owns field selection. Page listeners keep pan, pinch and capture bookkeeping.
  const pointers = new Map<number, Point>();
  let press: { readonly at: Point; moved: boolean } | null = null;
  let pinch: { distance: number; mid: Point } | null = null;
  let fieldAction: {
    readonly id: string | null;
    readonly pointerId: number;
    readonly target: HTMLElement;
  } | null = null;
  const cancelFieldAction = () => {
    if (fieldAction) {
      fieldAction = null;
      invalidatePressScope(root);
    }
  };
  const local = (event: PointerEvent | WheelEvent): Point => {
    const unit = readViewUnit(screen);
    const turn = readFrameTurn(screen.ownerDocument.documentElement);
    const box = screen.getBoundingClientRect();
    const client = { x: event.clientX, y: event.clientY };
    // Hidden or detached frames still use the unscaled offsets when a page span is zero.
    const at =
      box.width === 0 || box.height === 0
        ? pageRectToFrame(turn, box, { ...client, height: 0, width: 0 })
        : pageToGame(
            turn,
            { height: box.height, width: box.width, x: box.left, y: box.top },
            turn === 0 ? box : { height: box.width, width: box.height },
            client,
          );
    return { x: at.x / unit, y: at.y / unit };
  };
  const onChrome = (target: EventTarget | null) =>
    target instanceof Element &&
    target.closest(".ada-map-tools,.ada-map-hud-row .ada-button,.ada-map-panel") !== null;
  const pinchOf = (): { distance: number; mid: Point } | null => {
    const [a, b] = [...pointers.values()];
    return a && b
      ? {
          distance: Math.hypot(a.x - b.x, a.y - b.y),
          mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
        }
      : null;
  };
  const resolveFieldPointer: NonNullable<RootAction["resolvePointer"]> = (
    { physicalTarget },
    event,
  ) => {
    if (onChrome(physicalTarget)) {
      return undefined;
    }
    const current = view;
    if (!current) {
      return null;
    }
    if (fieldAction?.pointerId === event.pointerId) {
      const { id, target } = fieldAction;
      return id === null || chips.get(id) === target ? target : null;
    }
    if (event.type !== "pointerdown" || pointers.size !== 0) {
      return null;
    }
    // Captured by the root before bubbling, focus or selection can change the projection.
    const { inner } = layout();
    const areas: PressArea<string>[] = places().map((place) => {
      const art = chipRect(toScreen(inner, current, place));
      return { art, hit: hitAround(HIT_RULE, art), key: place.id };
    });
    // Exact ties go to the chip drawn on top: the later one in the map's order.
    const id = pressedArea(areas.reverse(), local(event)) ?? null;
    const target = id === null ? screen : chips.get(id);
    if (!target) {
      return null;
    }
    fieldAction = { id, pointerId: event.pointerId, target };
    return target;
  };
  // The root's pointer-release dispatcher owns both tap and hold activation on the field.
  const unbindField = actionRoot.bind(
    {
      activate: () => select(null),
      available: () => buttonAvailability(screen).kind === "available" && actionCurrent(screen),
      click: "element",
      hitTarget: "self",
      resolvePointer: resolveFieldPointer,
    },
    screen,
  );
  actionBindings.add({ dispose: unbindField });

  screen.addEventListener("pointerdown", (event) => {
    if (onChrome(event.target)) {
      return;
    }
    const at = local(event);
    pointers.set(event.pointerId, at);
    screen.setPointerCapture?.(event.pointerId);
    if (pointers.size === 1) {
      press = { at, moved: false };
    } else {
      cancelFieldAction();
      press = null;
      pinch = pinchOf();
    }
  });
  screen.addEventListener("pointermove", (event) => {
    const before = pointers.get(event.pointerId);
    if (!before || !view) {
      return;
    }
    const at = local(event);
    pointers.set(event.pointerId, at);
    const { field, inner } = layout();
    if (pointers.size >= 2) {
      const next = pinchOf();
      if (pinch && next && pinch.distance > 0) {
        const zoomed = zoomView(inner, field, next.distance / pinch.distance, next.mid, view);
        view = panView(
          inner,
          field,
          { x: next.mid.x - pinch.mid.x, y: next.mid.y - pinch.mid.y },
          zoomed.view,
        );
        renderQueue.schedule();
      }
      pinch = next;
      return;
    }
    if (press && !press.moved && exceedsSlop(MAP_SCREEN.dragThreshold, press.at, at)) {
      press.moved = true;
      cancelFieldAction();
    }
    if (press?.moved) {
      view = panView(inner, field, { x: at.x - before.x, y: at.y - before.y }, view);
      renderQueue.schedule();
    }
  });
  const release = (event: PointerEvent) => {
    if (!pointers.delete(event.pointerId)) {
      return;
    }
    if (pointers.size < 2) {
      pinch = null;
    }
    if (fieldAction?.pointerId === event.pointerId) {
      if (event.type === "pointerup") {
        fieldAction = null;
      } else {
        cancelFieldAction();
      }
    }
    if (pointers.size === 0) {
      press = null;
    }
  };
  screen.addEventListener("pointerup", release);
  screen.addEventListener("pointercancel", release);
  screen.addEventListener("lostpointercapture", release);
  screen.addEventListener(
    "wheel",
    (event) => {
      if (event.target instanceof Node && panel.contains(event.target)) {
        return;
      }
      event.preventDefault();
      const delta =
        event.deltaMode === 1 ? (event.deltaY * MAP_SCREEN.wheelStep) / 3 : event.deltaY;
      zoom(MAP_SCREEN.zoomStep ** (-delta / MAP_SCREEN.wheelStep), local(event));
    },
    { passive: false },
  );
  // Keyboard order follows screen order, the close X last (art/map.md "Interaction"): the tools
  // left to right, the places in reading order, the Place panel while it scrolls, its actions,
  // the footer left to right, then the X. Tab and the arrow keys both step through it.
  const focusOrder = () => [
    ...tools.querySelectorAll<HTMLButtonElement>("button"),
    ...placesLayer.querySelectorAll<HTMLButtonElement>("button"),
    ...(panel.tabIndex === 0 ? [panel] : []),
    travel,
    quest,
    job,
    track,
    galaxies,
    closeButton,
    closeX,
  ];
  const leaveForeground = registerForegroundSurface({
    dismiss: () => ({
      activate: options.onClose,
      available: () => !screen.hidden,
      element: frame.card,
    }),
    root: frame.card,
    tabTargets: focusOrder,
    targets: focusOrder,
  });
  const refit = () => {
    cancelFieldAction();
    presentation.clear();
    frame.fit();
    if (!screen.hidden && view) {
      const { field, inner } = layout();
      view = clampView(inner, field, view);
      render(true);
    }
  };
  // Font loads refit it; open() fits the map it shows. Each field render rewrites the map, so only
  // font loads trigger the watch.
  const stopRefits = watchRefits({ triggers: "fonts" }, refit, screen);
  let checkedAttached = false;
  const map = {
    close(): void {
      cancelFieldAction();
      renderQueue.cancel();
      presentation.clear();
      screen.hidden = shell.hidden = true;
      selected = null;
      view = null;
      pointers.clear();
      press = null;
      pinch = null;
    },
    dispose(): void {
      if (disposed) {
        return;
      }
      cancelFieldAction();
      disposed = true;
      leaveForeground();
      pointers.clear();
      press = null;
      pinch = null;
      for (const binding of actionBindings) {
        binding.dispose();
      }
      actionBindings.clear();
      chipBindings.clear();
      renderQueue.dispose();
      presentation.clear();
      stopRefits();
      window.removeEventListener(VIEW_SCALE_EVENT, refit);
      window.removeEventListener("resize", refit);
      for (const layout of chromeLayouts) {
        layout.dispose();
      }
      panelLayout.dispose();
      placeFooter.dispose();
      navigationFooter.dispose();
      shipMarker.dispose();
      frame.dispose();
      shell.remove();
    },
    element: shell,
    /** Focuses Galaxies, as the galaxy map it opened closes back to the local map. */
    focusGalaxies(): void {
      focusTarget(galaxies);
    },
    isOpen: () => !screen.hidden,
    locate(id: string): void {
      const place = places().find((place) => place.id === id);
      if (place) {
        goTo(place);
      }
    },
    /** Opens at the opening fit with nothing selected, focus on close. */
    open(): void {
      if (!checkedAttached) {
        actionRoot.assertBound(shell);
        checkedAttached = true;
      }
      addChips(places());
      cancelFieldAction();
      screen.hidden = shell.hidden = false;
      frame.fit();
      selected = null;
      view = null;
      render();
      focusDefault(closeButton);
    },
    /** Return from a selected place's quest, including after browsing another Locate endpoint. */
    questReturn(action: "quest" | "job"): () => void {
      const opener = action === "quest" ? quest : job;
      const origin = selected;
      const position = view;
      const side = state?.map.worldSide;
      return () => {
        if (screen.hidden) {
          return;
        }
        if (
          origin !== null &&
          side === state?.map.worldSide &&
          places().some(({ id }) => id === origin)
        ) {
          if (selected !== origin || view !== position) {
            cancelFieldAction();
            selected = origin;
            view = position;
          }
          render();
          if (!opener.hidden) {
            focusTarget(opener);
            return;
          }
        }
        focusTarget(galaxies);
      };
    },
    setState(next: MapScreenState): void {
      if (!screen.hidden) {
        addChips(next.map.places);
      }
      if (state?.map.worldSide !== next.map.worldSide) {
        cancelFieldAction();
        view = null;
        presentation.clear();
      }
      state = next;
      if (selected !== null && !places().some(({ id }) => id === selected)) {
        selected = null;
      }
      if (screen.hidden) {
        presentation.clear();
        return;
      }
      const changed = presentation.changed(mapPresentationContext(screen), next);
      const trackingChanged = trackingLabel(selectedPlace()) !== shownTrackingLabel;
      if (changed || trackingChanged) {
        render(trackingChanged);
      }
    },
  };
  try {
    // The completed panel includes its actions even while hidden.
    actionRoot.assertBound(shell);
    root.append(shell);
    checkedAttached = shell.isConnected;
    if (checkedAttached) {
      actionRoot.assertBound(shell);
    }
  } catch (error) {
    map.dispose();
    throw error;
  }
  window.addEventListener(VIEW_SCALE_EVENT, refit);
  window.addEventListener("resize", refit);
  return map;
}
