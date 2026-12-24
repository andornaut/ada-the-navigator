import { asRecord, isNonnegative } from "@andornaut/game-kit/runtime/json";
import { keysOf } from "@andornaut/game-kit/runtime/records";
import type { Size } from "@andornaut/game-kit/runtime/rect";

import {
  ABOARD_HOLODISK_FRAMES,
  type AboardArt,
  type CanvasBox,
  readAboardArt,
  type StoryBackgroundArt,
  type StoryOverlay,
  type StorySourceRect,
  type VectorSheet,
  vectorSheet,
  vectorSheetSource,
} from "../../art/index.ts";
import {
  ABOARD_BACKGROUNDS,
  ABOARD_STEP_IDS,
  type Background,
  BACKGROUND_ART,
  backgroundId,
} from "../../data/storybook.ts";
import { START_SCREEN, STORY_BACKGROUND, type SubjectBand } from "../layout/index.ts";
import { readStoryCompositionAssets, validStorySourceRect } from "./storyCompositions.ts";

export type { CanvasBox, StoryOverlay, StorySourceRect } from "../../art/index.ts";

// Art's storybook environments, their compatibility aliases, the rock glow transitions, the overnight
// sequence (art/storybook.md), and the aboard canvas with its ship and holodisk moment
// (art/aboard.md), read from the root manifest and the files it links as storyTransition,
// storyOvernight, aboard and titleScreen.

export const ART_MANIFEST_URL = "/art/manifest.json";

export interface ArtAsset {
  /** A composite background's base: the background its pages are placed as. */
  readonly base?: string;
  readonly displayHeight?: number;
  readonly displayWidth?: number;
  readonly height?: number;
  readonly id: string;
  readonly path: string;
  readonly sourceRect?: StorySourceRect;
  readonly svgSheet?: true;
  /** An overlay's top-left on the background canvas, in logical px. */
  readonly at?: { readonly x: number; readonly y: number };
  /** A composite background's overlay entries, drawn over its path in order. */
  readonly overlays?: readonly string[];
  /** A background's subject box, for the story camera. */
  readonly subject?: SubjectBand;
  /** The part of a background a thumbnail shows, logical px on its canvas. */
  readonly thumbnail?: {
    readonly height: number;
    readonly width: number;
    readonly x: number;
    readonly y: number;
  };
  readonly width?: number;
}

export interface StoryArtManifest {
  readonly aboard?: string;
  readonly assets?: readonly ArtAsset[];
  readonly storyCompositions?: string;
  readonly storyOvernight?: string;
  readonly storyTransition?: string;
  readonly titleScreen?: string;
}

/**
 * One step of the overnight sequence (art/storybook.md "Sequence"): fade an overlay in, breathe
 * an overlay's alpha once, or cross-fade the whole picture to a background, which ends the
 * overlays.
 */
export type OvernightStep =
  | {
      readonly fadeMs: number;
      readonly holdMs: number;
      readonly kind: "overlay";
      readonly overlay: StoryOverlay;
    }
  | { readonly kind: "breath"; readonly ms: number; readonly overlay: StoryOverlay }
  | {
      readonly fadeMs: number;
      readonly holdMs: number;
      readonly kind: "background";
      /** The background's composite overlays, which fade in with it. */
      readonly overlays: readonly StoryOverlay[];
      readonly url: string;
    };

/** The overnight sequence on the sleep page, with its reduced-motion replacement and totals. */
export interface Overnight {
  readonly durationMs: number;
  readonly from: string;
  readonly overlays: readonly StoryOverlay[];
  readonly reducedMotion: readonly OvernightStep[];
  readonly reducedMotionMs: number;
  readonly sleep: string;
  readonly steps: readonly OvernightStep[];
  readonly to: string;
}

/**
 * The holodisk moment aboard, in the overnight sequence's step schema: overlay steps only, each
 * fading its frame in over the last; the last frame holds until the next page, then fades out
 * over exitFadeMs.
 */
export interface Holodisk {
  readonly durationMs: number;
  readonly exitFadeMs: number;
  readonly overlays: readonly StoryOverlay[];
  readonly reducedMotion: readonly OvernightStep[];
  readonly reducedMotionMs: number;
  readonly steps: readonly OvernightStep[];
}

/** One cross-fade to an image over fadeMs (0 cuts), then a hold of holdMs. */
export interface TransitionStep {
  readonly fadeMs: number;
  readonly holdMs: number;
  /** The step's image, or null for the aboard page's field and ship, which have none. */
  readonly url: string | null;
  /** Layers belonging to this complete incoming background. */
  readonly overlays?: readonly StoryOverlay[];
}

/** A transition between two backgrounds' images, with its reduced-motion replacement. */
export interface StoryTransition {
  readonly from: string;
  readonly fromId: string;
  readonly reducedMotion: readonly TransitionStep[];
  readonly steps: readonly TransitionStep[];
  /** The last step's image, or null where it ends on the aboard field and ship. */
  readonly to: string | null;
  readonly toId: string;
}

export interface StoryArt extends StoryBackgroundArt {
  /** The ship's frame box on the aboard canvas, or null without Art's aboard data. */
  readonly aboard: CanvasBox | null;
  /** Each composite background's base, by key, for the keys whose base the game names. */
  readonly bases: Partial<Record<Background, Background>>;
  /** Each background's canvas size in logical px, from its entry's display size. */
  readonly canvases: Partial<Record<Background, Size>>;
  readonly holodisk: Holodisk | null;
  readonly overnight: Overnight | null;
  /** Each background's subject box, for the keys whose entry gives one. */
  readonly subjects: Partial<Record<Background, SubjectBand>>;
  readonly thumbnails: Partial<Record<Background, CanvasBox>>;
  readonly transitions: readonly StoryTransition[];
}

const urls = (assets: readonly ArtAsset[]) => new Map(assets.map(({ id, path }) => [id, path]));

/** Each background key's image URL, for the keys whose asset the manifest lists. */
export function storyBackgrounds(assets: readonly ArtAsset[]): Partial<Record<Background, string>> {
  const byId = urls(assets);
  return Object.fromEntries(
    Object.entries(BACKGROUND_ART).flatMap(([key, id]) => {
      const url = byId.get(id);
      return url ? [[key, url]] : [];
    }),
  ) as Partial<Record<Background, string>>;
}

/** Resolve a sequence image to its background key, retaining the current alias when it matches. */
export function storyBackgroundKey(
  backgrounds: StoryArt["backgrounds"],
  current: Background | null,
  url: string,
): Background | null {
  if (current && backgrounds[current] === url) {
    return current;
  }
  return keysOf(backgrounds).find((key) => backgrounds[key] === url) ?? null;
}

/**
 * Each background alias's base key: the background
 * whose entry its `base` names, so a page on the composite is placed as a page on the base.
 */
export function storyBases(assets: readonly ArtAsset[]): Partial<Record<Background, Background>> {
  const keyOf = new Map(Object.entries(BACKGROUND_ART).map(([key, id]) => [id, key]));
  return Object.fromEntries(
    Object.entries(BACKGROUND_ART).flatMap(([key, id]) => {
      const base = assets.find((asset) => asset.id === id)?.base;
      const baseKey = base === undefined ? undefined : keyOf.get(base);
      return baseKey && baseKey !== key ? [[key, baseKey]] : [];
    }),
  ) as Partial<Record<Background, Background>>;
}

/**
 * Each background key's subject box, for the keys whose entry gives rows top above bottom, with
 * its columns when the entry gives left before right.
 */
export function storySubjects(
  assets: readonly ArtAsset[],
): Partial<Record<Background, SubjectBand>> {
  return Object.fromEntries(
    Object.entries(BACKGROUND_ART).flatMap(([key, id]) => {
      const subject = assets.find((asset) => asset.id === id)?.subject;
      if (
        !subject ||
        !Number.isFinite(subject.top) ||
        !Number.isFinite(subject.bottom) ||
        subject.top > subject.bottom
      ) {
        return [];
      }
      const { left, right } = subject;
      const columns =
        left !== undefined &&
        right !== undefined &&
        Number.isFinite(left) &&
        Number.isFinite(right) &&
        left <= right
          ? { left, right }
          : {};
      return [[key, { bottom: subject.bottom, ...columns, top: subject.top }]];
    }),
  ) as Partial<Record<Background, SubjectBand>>;
}

/** An entry's canvas size from its display size, or the default story canvas without one. */
export function storyCanvas(assets: readonly ArtAsset[], id: string): Size {
  const { displayHeight: height, displayWidth: width } =
    assets.find((asset) => asset.id === id) ?? {};
  return height !== undefined &&
    width !== undefined &&
    Number.isFinite(height) &&
    Number.isFinite(width) &&
    height > 0 &&
    width > 0
    ? { height, width }
    : STORY_BACKGROUND;
}

/** Each background key's canvas size, for the keys the manifest lists. */
export function storyCanvases(assets: readonly ArtAsset[]): Partial<Record<Background, Size>> {
  return Object.fromEntries(
    Object.entries(BACKGROUND_ART).flatMap(([key, id]) =>
      assets.some((asset) => asset.id === id) ? [[key, storyCanvas(assets, id)]] : [],
    ),
  ) as Partial<Record<Background, Size>>;
}

/**
 * Each background key's thumbnail crop as a box on its canvas, for the keys whose entry gives a
 * positive rect inside its canvas; a thumbnail without one shows the whole canvas.
 */
export function storyThumbnails(
  assets: readonly ArtAsset[],
): Partial<Record<Background, CanvasBox>> {
  return Object.fromEntries(
    Object.entries(BACKGROUND_ART).flatMap(([key, id]) => {
      const rect = assets.find((asset) => asset.id === id)?.thumbnail;
      const canvas = storyCanvas(assets, id);
      if (
        !rect ||
        ![rect.x, rect.y, rect.width, rect.height].every(Number.isFinite) ||
        rect.x < 0 ||
        rect.y < 0 ||
        rect.width <= 0 ||
        rect.height <= 0 ||
        rect.x + rect.width > canvas.width ||
        rect.y + rect.height > canvas.height
      ) {
        return [];
      }
      const percent = (value: number, of: number) => (value / of) * 100;
      return [
        [
          key,
          {
            height: percent(rect.height, canvas.height),
            left: percent(rect.x, canvas.width),
            top: percent(rect.y, canvas.height),
            width: percent(rect.width, canvas.width),
          },
        ],
      ];
    }),
  ) as Partial<Record<Background, CanvasBox>>;
}

function readSteps(
  assets: readonly ArtAsset[],
  byId: ReadonlyMap<string, string>,
  value: unknown,
): readonly TransitionStep[] | null {
  if (!Array.isArray(value) || value.length === 0) {
    return null;
  }
  const steps = (value as unknown[]).map((entry): TransitionStep | null => {
    const { background, fadeMs, holdMs } = (entry ?? {}) as Record<string, unknown>;
    const url =
      typeof background === "string" && Object.values(ABOARD_STEP_IDS).includes(background)
        ? null
        : typeof background === "string"
          ? byId.get(background)
          : undefined;
    return url !== undefined &&
      typeof fadeMs === "number" &&
      typeof holdMs === "number" &&
      fadeMs >= 0 &&
      holdMs >= 0
      ? {
          fadeMs,
          holdMs,
          url,
          ...(typeof background === "string" && backgroundOverlays(assets, background).length > 0
            ? { overlays: backgroundOverlays(assets, background) }
            : {}),
        }
      : null;
  });
  return steps.every((step) => step !== null) ? steps : null;
}

/**
 * The transitions in Art's story transition file, each from its `from` image to its steps' last
 * image; one naming an asset the manifest lacks, or whose reduced-motion steps end elsewhere, is
 * left out.
 */
export function readStoryTransitions(
  assets: readonly ArtAsset[],
  data: unknown,
): StoryTransition[] {
  const byId = urls(assets);
  return Object.entries((data ?? {}) as Record<string, unknown>).flatMap(([name, value]) => {
    if (name === "version" || typeof value !== "object" || value === null) {
      return [];
    }
    const record = value as Record<string, unknown>;
    const from = typeof record.from === "string" ? byId.get(record.from) : undefined;
    const steps = readSteps(assets, byId, record.steps);
    const reducedMotion = readSteps(assets, byId, record.reducedMotion);
    const to = steps?.at(-1)?.url;
    const lastId = (value: unknown): string | undefined => {
      const last = Array.isArray(value) ? (value.at(-1) as { background?: unknown }) : undefined;
      return typeof last?.background === "string" ? last.background : undefined;
    };
    const toId = lastId(record.steps);
    return from &&
      typeof record.from === "string" &&
      steps &&
      reducedMotion &&
      to !== undefined &&
      toId &&
      lastId(record.reducedMotion) === toId
      ? [{ from, fromId: record.from, reducedMotion, steps, to, toId }]
      : [];
  });
}

/** The steps that play from one page's image to the next's, or null where the change cuts. */
export function transitionSteps(
  transitions: readonly StoryTransition[],
  from: string | undefined,
  to: string | null | undefined,
  reducedMotion: boolean,
): readonly TransitionStep[] | null {
  const transition = transitions.find((entry) => entry.from === from && entry.to === to);
  return transition ? (reducedMotion ? transition.reducedMotion : transition.steps) : null;
}

/** Select a logical scene's transition even when several scenes share one image URL. */
export function transitionStepsForBackgrounds(
  art: Pick<StoryArt, "bases" | "transitions">,
  reducedMotion: boolean,
  scenes: { readonly from: Background; readonly to: Background },
): readonly TransitionStep[] | null {
  const ids = (key: Background) => [backgroundId(key), backgroundId(art.bases[key] ?? key)];
  const destinations = ids(scenes.to);
  for (const fromId of ids(scenes.from)) {
    const transition = art.transitions.find(
      (entry) => entry.fromId === fromId && destinations.includes(entry.toId),
    );
    if (transition) {
      return reducedMotion ? transition.reducedMotion : transition.steps;
    }
  }
  return null;
}

/**
 * An entry's box on its background's canvas from its `at` (its top-left, logical px) and display
 * size, or null if it has no placement. Astra's sheet and every overlay are placed this way.
 */
function canvasBox(canvas: Size, entry: ArtAsset): CanvasBox | null {
  const { at, displayHeight, displayWidth } = entry;
  if (!at || !displayHeight || !displayWidth) {
    return null;
  }
  const percent = (value: number, of: number) => (value / of) * 100;
  return {
    height: percent(displayHeight, canvas.height),
    left: percent(at.x, canvas.width),
    top: percent(at.y, canvas.height),
    width: percent(displayWidth, canvas.width),
  };
}

/**
 * A manifest entry placed by its `at` over a background canvas of the given size, or null if it
 * is missing or unplaced.
 */
export function readOverlay(
  assets: readonly ArtAsset[],
  canvas: Size,
  id: string,
): StoryOverlay | null {
  const entry = assets.find((asset) => asset.id === id);
  const box = entry && canvasBox(canvas, entry);
  if (!entry || !box) {
    return null;
  }
  if (entry.sourceRect) {
    if (
      entry.width === undefined ||
      entry.height === undefined ||
      !validStorySourceRect({ height: entry.height, width: entry.width }, entry.sourceRect)
    ) {
      return null;
    }
    return {
      box,
      id,
      source: { height: entry.height, rect: entry.sourceRect, width: entry.width },
      url: entry.path,
    };
  }
  return { box, id, url: entry.path };
}

/**
 * The overlays a background entry's `overlays` lists, drawn over its path in order, such as Ada's
 * sprites; none when it lists none, or when one it lists is missing or unplaced, so the
 * background draws as its path alone.
 */
export function backgroundOverlays(
  assets: readonly ArtAsset[],
  id: string,
): readonly StoryOverlay[] {
  const names = assets.find((asset) => asset.id === id)?.overlays ?? [];
  const canvas = storyCanvas(assets, id);
  const overlays = names.map((name) => readOverlay(assets, canvas, name));
  return overlays.every((overlay) => overlay !== null) ? overlays : [];
}

/** Each composite background's overlays, for the keys whose entry lists placed overlays. */
export function storyComposites(
  assets: readonly ArtAsset[],
): Partial<Record<Background, readonly StoryOverlay[]>> {
  return Object.fromEntries(
    Object.entries(BACKGROUND_ART).flatMap(([key, id]) => {
      const overlays = backgroundOverlays(assets, id);
      return overlays.length > 0 ? [[key, overlays]] : [];
    }),
  ) as Partial<Record<Background, readonly StoryOverlay[]>>;
}

function readOvernightSteps(
  assets: readonly ArtAsset[],
  overlays: ReadonlyMap<string, StoryOverlay>,
  byId: ReadonlyMap<string, string>,
  value: unknown,
): OvernightStep[] | null {
  if (!Array.isArray(value) || value.length === 0) {
    return null;
  }
  const steps = (value as unknown[]).map((entry): OvernightStep | null => {
    const step = (entry ?? {}) as Record<string, unknown>;
    if (typeof step.breath === "string") {
      const overlay = overlays.get(step.breath);
      return overlay && isNonnegative(step.ms) && step.ms > 0
        ? { kind: "breath", ms: step.ms, overlay }
        : null;
    }
    if (!isNonnegative(step.fadeMs) || !isNonnegative(step.holdMs)) {
      return null;
    }
    if (typeof step.overlay === "string") {
      const overlay = overlays.get(step.overlay);
      return overlay
        ? { fadeMs: step.fadeMs, holdMs: step.holdMs, kind: "overlay", overlay }
        : null;
    }
    const id = typeof step.background === "string" ? step.background : undefined;
    const url = id === undefined ? undefined : byId.get(id);
    return id !== undefined && url
      ? {
          fadeMs: step.fadeMs,
          holdMs: step.holdMs,
          kind: "background",
          overlays: backgroundOverlays(assets, id),
          url,
        }
      : null;
  });
  return steps.every((step) => step !== null) ? steps : null;
}

/** How long a list of overnight steps plays. */
export function overnightMs(steps: readonly OvernightStep[]): number {
  return steps.reduce(
    (sum, step) => sum + (step.kind === "breath" ? step.ms : step.fadeMs + step.holdMs),
    0,
  );
}

// A sequence's overlays over the background `on`, each at its manifest `at`; null if any is
// missing or misplaced, or none.
function readPlaced(
  assets: readonly ArtAsset[],
  on: unknown,
  value: unknown,
): StoryOverlay[] | null {
  if (typeof on !== "string") {
    return null;
  }
  const canvas = storyCanvas(assets, on);
  const placed = Object.entries((value ?? {}) as Record<string, unknown>).map(([id, entry]) => {
    const at = (entry as { at?: { x?: unknown; y?: unknown } } | null)?.at;
    const manifest = assets.find((asset) => asset.id === id)?.at;
    const overlay = readOverlay(assets, canvas, id);
    return overlay && manifest && at?.x === manifest.x && at.y === manifest.y ? overlay : null;
  });
  return placed.length > 0 && placed.every((overlay) => overlay !== null) ? placed : null;
}

/**
 * Art's overnight sequence (story-overnight.json), or null if any part is missing: each named
 * background and overlay in the manifest, each overlay at its manifest `at`, both step lists
 * ending on the `to` background and each matching its stated total.
 */
export function readOvernight(assets: readonly ArtAsset[], data: unknown): Overnight | null {
  const record = (data as { overnight?: unknown } | null)?.overnight;
  if (!record || typeof record !== "object") {
    return null;
  }
  const value = record as Record<string, unknown>;
  const byId = urls(assets);
  const image = (id: unknown) => (typeof id === "string" ? byId.get(id) : undefined);
  const from = image(value.from);
  const sleep = image(value.sleep);
  const to = image(value.to);
  const placed = readPlaced(assets, value.from, value.overlays);
  if (!from || !sleep || !to || !placed) {
    return null;
  }
  const overlays = new Map(placed.map((overlay) => [overlay.id, overlay]));
  const steps = readOvernightSteps(assets, overlays, byId, value.steps);
  const reducedMotion = readOvernightSteps(assets, overlays, byId, value.reducedMotion);
  const ends = (list: readonly OvernightStep[] | null) => {
    const last = list?.at(-1);
    return last?.kind === "background" && last.url === to;
  };
  if (
    !steps ||
    !reducedMotion ||
    !ends(steps) ||
    !ends(reducedMotion) ||
    overnightMs(steps) !== value.durationMs ||
    overnightMs(reducedMotion) !== value.reducedMotionMs
  ) {
    return null;
  }
  return {
    durationMs: overnightMs(steps),
    from,
    overlays: placed,
    reducedMotion,
    reducedMotionMs: overnightMs(reducedMotion),
    sleep,
    steps,
    to,
  };
}

// A box in the ship's 96 px frame (its top-left `at` and size in frame px) as a box on the
// aboard canvas, where the frame is drawn ship.size square about ship.centre.
function frameBox(
  aboard: Pick<AboardArt, "canvas" | "ship">,
  box: { readonly height: number; readonly width: number; readonly x: number; readonly y: number },
): CanvasBox {
  const { canvas, ship } = aboard;
  const scale = ship.size / START_SCREEN.ship.frame;
  const percent = (value: number, of: number) => (value / of) * 100;
  return {
    height: percent(box.height * scale, canvas.height),
    left: percent(ship.centre.x - ship.size / 2 + box.x * scale, canvas.width),
    top: percent(ship.centre.y - ship.size / 2 + box.y * scale, canvas.height),
    width: percent(box.width * scale, canvas.width),
  };
}

/** The ship's frame box on the aboard canvas, as a box on that canvas. */
export function aboardShipBox(aboard: Pick<AboardArt, "canvas" | "ship">): CanvasBox {
  const { frame } = START_SCREEN.ship;
  return frameBox(aboard, { height: frame, width: frame, x: 0, y: 0 });
}

/**
 * Art's holodisk moment (aboard.json `holodisk`), or null if any part is missing: each frame a
 * manifest entry at the `at` aboard.json gives, in frame px, drawn over the ship in its frame
 * box at the frame's scale; both step lists overlay steps only and each matching its stated
 * total.
 */
export function readHolodisk(
  assets: readonly ArtAsset[],
  aboard: Pick<AboardArt, "canvas" | "ship"> | null,
  data: unknown,
): Holodisk | null {
  const record = asRecord(asRecord(data)?.holodisk);
  if (
    !aboard ||
    !record ||
    assets.some(({ id, svgSheet }) => svgSheet && ABOARD_HOLODISK_FRAMES.has(id))
  ) {
    return null;
  }
  const placed = Object.entries(asRecord(record.overlays) ?? {}).map(([id, entry]) => {
    const at = asRecord(asRecord(entry)?.at);
    const frame = assets.find((asset) => asset.id === id);
    const { displayHeight: height, displayWidth: width } = frame ?? {};
    return frame?.at &&
      at?.x === frame.at.x &&
      at.y === frame.at.y &&
      height !== undefined &&
      width !== undefined &&
      height > 0 &&
      width > 0
      ? { box: frameBox(aboard, { height, width, ...frame.at }), id, url: frame.path }
      : null;
  });
  if (
    placed.length === 0 ||
    !placed.every((overlay) => overlay !== null) ||
    !isNonnegative(record.exitFadeMs)
  ) {
    return null;
  }
  const overlays = new Map(placed.map((overlay) => [overlay.id, overlay]));
  const steps = readOvernightSteps(assets, overlays, urls(assets), record.steps);
  const reducedMotion = readOvernightSteps(assets, overlays, urls(assets), record.reducedMotion);
  const frames = (list: readonly OvernightStep[] | null) =>
    list?.every((step) => step.kind === "overlay") === true;
  if (
    !frames(steps) ||
    !frames(reducedMotion) ||
    overnightMs(steps!) !== record.durationMs ||
    overnightMs(reducedMotion!) !== record.reducedMotionMs
  ) {
    return null;
  }
  return {
    durationMs: overnightMs(steps!),
    exitFadeMs: record.exitFadeMs,
    overlays: placed,
    reducedMotion: reducedMotion!,
    reducedMotionMs: overnightMs(reducedMotion!),
    steps: steps!,
  };
}

/** The overnight steps that play, the reduced-motion ones when motion is reduced. */
export function overnightSteps(
  overnight: Pick<Overnight, "reducedMotion" | "steps">,
  reducedMotion: boolean,
): readonly OvernightStep[] {
  return reducedMotion ? overnight.reducedMotion : overnight.steps;
}

/** How long the sleep page lasts, in seconds: its overnight steps' total. */
export function overnightSeconds(overnight: Overnight, reducedMotion: boolean): number {
  return (reducedMotion ? overnight.reducedMotionMs : overnight.durationMs) / 1000;
}

/** A breath's alpha `ms` into it: `(1 - cos(2 pi t / ms)) / 2`, 0 at both ends and 1 midway. */
export function breathAlpha(ms: number, t: number): number {
  return (1 - Math.cos((2 * Math.PI * t) / ms)) / 2;
}

/** A breath as linear keyframes, `samples` intervals of its alpha curve. */
export function breathKeyframes(samples: number): { offset: number; opacity: number }[] {
  return Array.from({ length: samples + 1 }, (_, index) => ({
    offset: index / samples,
    opacity: breathAlpha(1, index / samples),
  }));
}

const fetchJson = async (url: string): Promise<unknown> => {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`${url}: ${response.status}`);
  }
  return response.json();
};

let holodiskSheet:
  { readonly path: string; readonly xml: Promise<VectorSheet | undefined> } | undefined;

async function fetchHolodiskSheet(path: string): Promise<VectorSheet | undefined> {
  if (holodiskSheet?.path === path) {
    return holodiskSheet.xml;
  }
  const xml = fetch(path).then(async (response) => {
    if (!response.ok) {
      throw new Error(`${path}: ${response.status}`);
    }
    return vectorSheet(await response.text());
  });
  holodiskSheet = { path, xml };
  try {
    return await xml;
  } catch (error) {
    if (holodiskSheet?.xml === xml) {
      holodiskSheet = undefined;
    }
    throw error;
  }
}

async function loadHolodisk(
  assets: readonly ArtAsset[],
  aboard: AboardArt | null,
  data: unknown,
): Promise<Holodisk | null> {
  const frames = assets.filter(({ id }) => ABOARD_HOLODISK_FRAMES.has(id));
  if (!frames.some(({ svgSheet }) => svgSheet)) {
    return readHolodisk(assets, aboard, data);
  }
  const path = frames[0]!.path;
  if (
    frames.length !== ABOARD_HOLODISK_FRAMES.size ||
    new Set(frames.map(({ id }) => id)).size !== ABOARD_HOLODISK_FRAMES.size ||
    !/^\/art\/[\w/-]+\.svg$/u.test(path) ||
    frames.some(
      (frame) => frame.svgSheet !== true || frame.path !== path || frame.sourceRect !== undefined,
    )
  ) {
    return null;
  }
  try {
    const xml = await fetchHolodiskSheet(path);
    const resolved = new Map(
      frames.map((frame) => {
        const { at, height, width } = frame;
        if (
          !at ||
          height === undefined ||
          width === undefined ||
          !Number.isFinite(height) ||
          !Number.isFinite(width) ||
          height <= 0 ||
          width <= 0
        ) {
          throw new Error(`Invalid Aboard holodisk dimensions: ${frame.id}`);
        }
        const member = {
          ...frame,
          // Each root's viewBox starts at its `at` in the ship's frame.
          path: vectorSheetSource(xml, path, { height, id: frame.id, width }, at),
        };
        delete member.svgSheet;
        return [frame.id, member] as const;
      }),
    );
    return readHolodisk(
      assets.map((asset) => resolved.get(asset.id) ?? asset),
      aboard,
      data,
    );
  } catch {
    return null;
  }
}

/**
 * Every aboard background's canvas or subject band from Art's aboard data, in place of a manifest
 * entry's: the aboard pages share one transparent canvas. None without the data.
 */
export function aboardPlacement<K extends "canvas" | "subject">(
  aboard: Pick<AboardArt, K> | null,
  key: K,
): Partial<Record<Background, AboardArt[K]>> {
  return aboard
    ? Object.fromEntries(ABOARD_BACKGROUNDS.map((background) => [background, aboard[key]]))
    : {};
}

/**
 * Fetches the manifest and its story transition, overnight, aboard and title screen files; no
 * art, no transitions, no overnight sequence, or no aboard ship and holodisk moment past a
 * failure.
 */
export async function loadStoryArt(supplied?: StoryArtManifest): Promise<StoryArt> {
  const manifest =
    supplied ?? ((await fetchJson(ART_MANIFEST_URL).catch(() => ({}))) as StoryArtManifest);
  const originalAssets = manifest.assets ?? [];
  const linked = (url: string | undefined) =>
    url ? fetchJson(url).catch(() => ({})) : Promise.resolve({});
  const [transition, overnight, aboardData, title, compositions] = await Promise.all([
    linked(manifest.storyTransition),
    linked(manifest.storyOvernight),
    linked(manifest.aboard),
    linked(manifest.titleScreen),
    linked(manifest.storyCompositions),
  ]);
  const aboard = readAboardArt(asRecord(asRecord(title)?.ship)?.frame, aboardData);
  const assets = manifest.storyCompositions
    ? (readStoryCompositionAssets(originalAssets, compositions) ?? [])
    : originalAssets;
  return {
    aboard: aboard && aboardShipBox(aboard),
    backgrounds: storyBackgrounds(assets),
    bases: storyBases(assets),
    canvases: { ...storyCanvases(assets), ...aboardPlacement(aboard, "canvas") },
    composites: storyComposites(assets),
    holodisk: await loadHolodisk(assets, aboard, aboardData),
    overnight: readOvernight(assets, overnight),
    subjects: { ...storySubjects(assets), ...aboardPlacement(aboard, "subject") },
    thumbnails: storyThumbnails(assets),
    transitions: readStoryTransitions(assets, transition),
  };
}
