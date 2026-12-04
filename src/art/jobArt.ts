import { GALAXY_ID } from "../data/galaxies.ts";
import { GALAXY_LANDMARK_KINDS, type GalaxyLandmarkKind } from "../data/jobs.ts";
import type { GalaxyNumber } from "../data/types.ts";
import { modulo } from "../lib/index.ts";
import type { Vec } from "../model/index.ts";
import { loopFrame } from "./worldArt.ts";

// The station jobs' art in flight (art/jobs.md, art/landmarks.md), from public/art/jobs.json, the
// core manifest's landmark-* and hunt-glint entries and each galaxy manifest's own landmarks: the
// shared landmark kinds, each galaxy's own two, a hunt's search area rim and its lost item's
// glint with its ping.

export interface JobFrame {
  readonly displayHeight?: number;
  readonly displayWidth?: number;
  readonly frames?: Readonly<Record<string, number>>;
  readonly id: string;
  readonly loop?: readonly { readonly frame: number; readonly ms: number }[];
  readonly pivot: Vec;
}

/** One layer of a landmark: its frame, the jobs.json tint it takes, and its keyline kind. */
export interface LandmarkLayer<T extends JobFrame = JobFrame> {
  readonly frame: T;
  readonly keyline?: string;
  readonly tint?: "nebulaCore" | "nebulaOuter";
}

/** A moving landmark: whole frames in turn every `frameMs`, looping; reduced motion holds one. */
export interface LandmarkMotion<T extends JobFrame = JobFrame> {
  readonly frameMs: number;
  readonly frames: readonly T[];
  readonly keyline?: string;
  /** The index of the frame reduced motion holds. */
  readonly reducedFrame: number;
}

/**
 * A galaxy's own landmark kind (art/landmarks.md): still layers bottom first, or a moving kind's
 * frames, from that galaxy's manifest.
 */
export type GalaxyLandmarkArt<T extends JobFrame = JobFrame> =
  | { readonly galaxy: string; readonly layers: readonly LandmarkLayer<T>[] }
  | { readonly galaxy: string; readonly motion: LandmarkMotion<T> };

export interface JobArt<T extends JobFrame = JobFrame> {
  readonly beacon?: LandmarkMotion<T>;
  /** Each galaxy's own landmark kinds whose frames are loaded, by kind. */
  readonly kinds?: Readonly<Partial<Record<GalaxyLandmarkKind, GalaxyLandmarkArt<T>>>>;
  readonly glint?: {
    readonly asset: T;
    readonly keyline?: string;
    readonly loop: readonly { readonly frame: number; readonly ms: number }[];
    readonly loopMs: number;
    readonly ping: {
      readonly aspect: number;
      /** Held alpha steps in ascending `from` of the ping's progress. */
      readonly fade: {
        readonly steps: readonly { readonly alpha: number; readonly from: number }[];
      };
      readonly from: number;
      readonly lightInk: number;
      readonly ms: number;
      readonly to: number;
      /** Stroke width at the start and the end of the ping, linear in its progress. */
      readonly width: readonly [number, number];
    };
    /** The frame reduced motion holds. */
    readonly rest: number;
  };
  readonly mapArea?: MapArea;
  readonly nebula?: readonly LandmarkLayer<T>[];
  readonly searchArea?: {
    readonly alpha: number;
    readonly dash: readonly [number, number];
    readonly lightInk: { readonly alpha: number; readonly width: number };
    readonly width: number;
  };
  /** Each galaxy's nebula tints, by stable galaxy id, with `base` for the rest. */
  readonly tints: Readonly<
    Record<string, { readonly nebulaCore: number; readonly nebulaOuter: number }>
  >;
  readonly wreck?: readonly LandmarkLayer<T>[];
}

/** The Map's search area (art/map.md "Search area"). */
export interface MapArea {
  readonly colour: string;
  readonly dash: readonly [number, number];
  readonly ink: number;
  readonly minRadius: number;
  readonly width: number;
}

type Fields = Record<string, unknown>;

const fields = (value: unknown): Fields | undefined =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Fields) : undefined;
const finite = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);
const positive = (value: unknown): value is number => finite(value) && value > 0;
const hex = (value: unknown): value is string =>
  typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);
const dashPair = (value: unknown): value is [number, number] =>
  Array.isArray(value) && value.length === 2 && value.every(positive);

function frameOf<T extends JobFrame>(assets: readonly T[], id: unknown): T | undefined {
  const asset = assets.find((entry) => entry.id === id);
  return asset && positive(asset.displayWidth) && positive(asset.displayHeight) ? asset : undefined;
}

function readLayers<T extends JobFrame>(
  assets: readonly T[],
  value: unknown,
): LandmarkLayer<T>[] | undefined {
  const layers = fields(value)?.layers;
  if (!Array.isArray(layers) || layers.length === 0) {
    return undefined;
  }
  const read = layers.map((entry) => {
    const layer = fields(entry);
    const frame = frameOf(assets, layer?.id);
    const tint = layer?.tint;
    if (!frame || (tint !== undefined && tint !== "nebulaCore" && tint !== "nebulaOuter")) {
      return undefined;
    }
    return {
      frame,
      ...(typeof layer!.keyline === "string" ? { keyline: layer!.keyline } : {}),
      ...(tint ? { tint } : {}),
    } as LandmarkLayer<T>;
  });
  return read.every((layer) => layer !== undefined) ? read : undefined;
}

/** A moving landmark's two or more frames, frameMs and the frame reduced motion holds. */
function readMotion<T extends JobFrame>(
  assets: readonly T[],
  value: unknown,
): LandmarkMotion<T> | undefined {
  const motion = fields(value);
  const ids = motion?.frames;
  if (!Array.isArray(ids) || ids.length < 2 || !positive(motion!.frameMs)) {
    return undefined;
  }
  const frames = ids.map((id) => frameOf(assets, id));
  const held = ids.indexOf(motion!.reducedMotion);
  if (!frames.every((frame) => frame !== undefined) || held < 0) {
    return undefined;
  }
  return {
    frameMs: motion!.frameMs,
    frames,
    reducedFrame: held,
    ...(typeof motion!.keyline === "string" ? { keyline: motion!.keyline } : {}),
  };
}

const GALAXY_LANDMARK_KIND_SET: ReadonlySet<string> = new Set(
  Object.values(GALAXY_LANDMARK_KINDS).flat(),
);

/** Each galaxy's own kinds whose frames `assets` holds, from jobs.json `landmarks`. */
function readGalaxyKinds<T extends JobFrame>(
  assets: readonly T[],
  landmarks: Fields,
): JobArt<T>["kinds"] {
  const kinds: Partial<Record<GalaxyLandmarkKind, GalaxyLandmarkArt<T>>> = {};
  for (const [kind, value] of Object.entries(landmarks)) {
    const galaxy = fields(value)?.galaxy;
    if (typeof galaxy !== "string" || !GALAXY_LANDMARK_KIND_SET.has(kind)) {
      continue;
    }
    const layers = readLayers(assets, value);
    const motion = layers ? undefined : readMotion(assets, value);
    if (layers) {
      kinds[kind as GalaxyLandmarkKind] = { galaxy, layers };
    } else if (motion) {
      kinds[kind as GalaxyLandmarkKind] = { galaxy, motion };
    }
  }
  return Object.keys(kinds).length > 0 ? kinds : undefined;
}

function readGlint<T extends JobFrame>(assets: readonly T[], value: unknown): JobArt<T>["glint"] {
  const glint = fields(value);
  const ping = fields(glint?.ping);
  const asset = frameOf(assets, glint?.id);
  const loop = asset?.loop ?? [];
  const loopMs = loop.reduce((sum, step) => sum + step.ms, 0);
  const rest = asset?.frames?.[String(glint?.reducedMotion)];
  const width = ping?.width;
  const steps = fields(ping?.fade)?.steps;
  if (
    !asset ||
    !(loopMs > 0) ||
    !finite(rest) ||
    !ping ||
    !positive(ping.from) ||
    !positive(ping.to) ||
    !positive(ping.ms) ||
    !Array.isArray(width) ||
    width.length !== 2 ||
    !width.every(positive) ||
    !positive(ping.lightInk) ||
    !positive(ping.aspect) ||
    !Array.isArray(steps) ||
    steps.length === 0 ||
    !steps.every(
      (step, index) =>
        finite(fields(step)?.alpha) &&
        finite(fields(step)?.from) &&
        (index === 0
          ? fields(step)!.from === 0
          : (fields(step)!.from as number) > (fields(steps[index - 1])!.from as number)),
    )
  ) {
    return undefined;
  }
  return {
    asset,
    loop,
    loopMs,
    ping: {
      aspect: ping.aspect,
      fade: {
        steps: (steps as Fields[]).map((step) => ({
          alpha: step.alpha as number,
          from: step.from as number,
        })),
      },
      from: ping.from,
      lightInk: ping.lightInk,
      ms: ping.ms,
      to: ping.to,
      width: [width[0] as number, width[1] as number],
    },
    rest,
    ...(typeof glint!.keyline === "string" ? { keyline: glint!.keyline } : {}),
  };
}

/** The Map's search area tokens from jobs.json, or undefined if malformed. */
export function readMapArea(value: unknown): MapArea | undefined {
  const area = fields(fields(value)?.mapArea);
  return area &&
    hex(area.colour) &&
    positive(area.width) &&
    positive(area.ink) &&
    dashPair(area.dash) &&
    positive(area.minRadius)
    ? {
        colour: area.colour,
        dash: [area.dash[0], area.dash[1]],
        ink: area.ink,
        minRadius: area.minRadius,
        width: area.width,
      }
    : undefined;
}

/**
 * jobs.json, version 1, with the frames the loaded assets hold. A malformed part has no art and
 * keeps its placeholder; a malformed file has none at all.
 */
export function readJobArt<T extends JobFrame>(
  assets: readonly T[],
  value: unknown,
): JobArt<T> | undefined {
  const file = fields(value);
  const landmarks = fields(file?.landmarks);
  const tintTable = fields(file?.tints);
  if (file?.version !== 1 || !landmarks || !tintTable) {
    return undefined;
  }
  const tints: Record<string, { nebulaCore: number; nebulaOuter: number }> = {};
  for (const [galaxy, entry] of Object.entries(tintTable)) {
    const tint = fields(entry);
    if (hex(tint?.nebulaCore) && hex(tint?.nebulaOuter)) {
      tints[galaxy] = {
        nebulaCore: Number.parseInt(tint.nebulaCore.slice(1), 16),
        nebulaOuter: Number.parseInt(tint.nebulaOuter.slice(1), 16),
      };
    }
  }
  if (!tints.base) {
    return undefined;
  }
  const area = fields(file.searchArea);
  const ink = fields(area?.lightInk);
  const searchArea =
    area &&
    positive(area.width) &&
    finite(area.alpha) &&
    dashPair(area.dash) &&
    positive(ink?.width) &&
    finite(ink.alpha)
      ? {
          alpha: area.alpha,
          dash: [area.dash[0], area.dash[1]] as const,
          lightInk: { alpha: ink.alpha, width: ink.width },
          width: area.width,
        }
      : undefined;
  const nebula = readLayers(assets, landmarks.nebula);
  const wreck = readLayers(assets, landmarks.wreck);
  const beacon = readMotion(assets, landmarks.beacon);
  const kinds = readGalaxyKinds(assets, landmarks);
  const glint = readGlint(assets, file.glint);
  const mapArea = readMapArea(file);
  return {
    tints,
    ...(nebula ? { nebula } : {}),
    ...(wreck ? { wreck } : {}),
    ...(beacon ? { beacon } : {}),
    ...(kinds ? { kinds } : {}),
    ...(glint ? { glint } : {}),
    ...(searchArea ? { searchArea } : {}),
    ...(mapArea ? { mapArea } : {}),
  };
}

/** A galaxy's nebula tint, or the base one. */
export function nebulaTint(
  art: Pick<JobArt, "tints">,
  galaxy: GalaxyNumber,
  tint: "nebulaCore" | "nebulaOuter",
): number {
  return (art.tints[GALAXY_ID[galaxy]] ?? art.tints.base!)[tint];
}

/**
 * A moving landmark's frame index at timeMs: each frame in turn for frameMs, looping; reduced
 * motion holds its frame.
 */
export function landmarkMotionFrame(
  motion: LandmarkMotion,
  reducedMotion: boolean,
  timeMs: number,
): number {
  if (reducedMotion) {
    return motion.reducedFrame;
  }
  const count = motion.frames.length;
  return modulo(count, Math.floor(timeMs / motion.frameMs));
}

/** The glint's sheet frame at timeMs, from its loop; reduced motion holds rest. */
export function glintFrame(
  glint: NonNullable<JobArt["glint"]>,
  reducedMotion: boolean,
  timeMs: number,
): number {
  return reducedMotion ? glint.rest : loopFrame(glint, 0, timeMs);
}

/**
 * The glint's ping at timeMs: a ring growing across from `from` to `to` px over `ms`, `aspect`
 * as tall as wide, its stroke narrowing linearly across `width` and its alpha held in the fade
 * steps; none under reduced motion.
 */
export function glintPing(
  glint: NonNullable<JobArt["glint"]>,
  reducedMotion: boolean,
  timeMs: number,
): { alpha: number; height: number; stroke: number; width: number } | null {
  if (reducedMotion) {
    return null;
  }
  const { aspect, fade, from, ms, to, width: stroke } = glint.ping;
  const t = modulo(ms, timeMs) / ms;
  const width = from + (to - from) * t;
  let alpha = 1;
  for (const step of fade.steps) {
    if (t >= step.from) {
      alpha = step.alpha;
    }
  }
  return {
    alpha,
    height: width * aspect,
    stroke: stroke[0] + (stroke[1] - stroke[0]) * t,
    width,
  };
}

/**
 * A closed path cut into dashes `on` long and `off` apart along its length, as the runs of points
 * each dash covers (Phaser's Graphics draws no dashes of its own).
 */
export function dashes(points: readonly Vec[], [on, off]: readonly [number, number]): Vec[][] {
  const runs: Vec[][] = [];
  const period = on + off;
  let travelled = 0;
  let run: Vec[] | null = null;
  for (let index = 0; index < points.length; index++) {
    const a = points[index]!;
    const b = points[(index + 1) % points.length]!;
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    let at = 0;
    while (at < length) {
      const phase = travelled % period;
      const drawing = phase < on;
      const step = Math.min(length - at, drawing ? on - phase : period - phase);
      const from = { x: a.x + ((b.x - a.x) * at) / length, y: a.y + ((b.y - a.y) * at) / length };
      const to = {
        x: a.x + ((b.x - a.x) * (at + step)) / length,
        y: a.y + ((b.y - a.y) * (at + step)) / length,
      };
      if (drawing) {
        if (!run) {
          run = [from];
          runs.push(run);
        }
        run.push(to);
      } else {
        run = null;
      }
      at += step;
      travelled += step;
    }
  }
  return runs;
}
