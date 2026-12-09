import { pressedStripTiming } from "@andornaut/game-kit/runtime/ui/hudDisc";

import index from "../../public/art/ui/hud-discs.json" with { type: "json" };

/** One HUD disc's faces from Art's index (art/controls.md "HUD disc strips"). */
export interface HudDiscFaces {
  /** The disabled face, or null where the disc has none. */
  readonly disabled: string | null;
  /**
   * The pressed strip's play time: every frame at the first frame's duration, the last then held
   * (the Kit's pressedStripTiming).
   */
  readonly durationMs: number;
  /** The focus face, or null where the disc's own focus cue serves. */
  readonly focus: string | null;
  /** One frame's size in logical px. */
  readonly frame: { readonly height: number; readonly width: number };
  readonly frames: number;
  /** The disc's display opacity. */
  readonly opacity: number;
  readonly pressedStrip: string;
  /** The refusal cue's tinted face, or null. */
  readonly refused: string | null;
  readonly rest: string;
}

const FACE_URL = /^\/art\/ui\/hud-discs\/[a-z0-9-]+\.svg$/u;

/**
 * Reads Art's HUD disc index. Throws a TypeError naming the first malformed field: an unknown
 * version, a face outside public/art/ui/hud-discs, a frame count below two, frame times the Kit
 * cannot play (frames before the last of unequal duration) or a total that is not their sum.
 */
export function readHudDiscs(value: unknown): Readonly<Record<string, HudDiscFaces>> {
  const fail = (path: string): never => {
    throw new TypeError(`Invalid HUD disc index: ${path}`);
  };
  const record = (field: unknown, path: string): Record<string, unknown> =>
    typeof field === "object" && field !== null && !Array.isArray(field)
      ? (field as Record<string, unknown>)
      : fail(path);
  const url = (field: unknown, path: string): string =>
    typeof field === "string" && FACE_URL.test(field) ? field : fail(path);
  const optional = (field: unknown, path: string): string | null =>
    field === null ? null : url(field, path);
  const whole = (field: unknown, path: string): number =>
    typeof field === "number" && Number.isInteger(field) && field > 0 ? field : fail(path);
  const root = record(value, "index");
  if (root.version !== 1) {
    fail("version");
  }
  const discs = record(root.discs, "discs");
  return Object.fromEntries(
    Object.entries(discs).map(([id, entry]): [string, HudDiscFaces] => {
      const at = `discs.${id}`;
      const disc = record(entry, at);
      const frame = record(disc.frame, `${at}.frame`);
      const frames = whole(disc.frames, `${at}.frames`);
      const durationMs = whole(disc.durationMs, `${at}.durationMs`);
      const frameMs = Array.isArray(disc.frameMs)
        ? disc.frameMs.map((ms, slot) => whole(ms, `${at}.frameMs.${slot}`))
        : fail(`${at}.frameMs`);
      if (frames < 2 || frameMs.length !== frames) {
        fail(`${at}.frames`);
      }
      let timing: ReturnType<typeof pressedStripTiming>;
      try {
        timing = pressedStripTiming(frameMs);
      } catch {
        return fail(`${at}.frameMs`);
      }
      if (frameMs.reduce((total, ms) => total + ms, 0) !== durationMs) {
        fail(`${at}.durationMs`);
      }
      const { opacity } = disc;
      return [
        id,
        {
          disabled: optional(disc.disabled, `${at}.disabled`),
          durationMs: timing.durationMs,
          focus: optional(disc.focus, `${at}.focus`),
          frame: {
            height: whole(frame.height, `${at}.frame.height`),
            width: whole(frame.width, `${at}.frame.width`),
          },
          frames,
          opacity:
            typeof opacity === "number" && opacity > 0 && opacity <= 1
              ? opacity
              : fail(`${at}.opacity`),
          pressedStrip: url(disc.pressedStrip, `${at}.pressedStrip`),
          refused: optional(disc.refused, `${at}.refused`),
          rest: url(disc.rest, `${at}.rest`),
        },
      ];
    }),
  );
}

export const HUD_DISCS = readHudDiscs(index);

/** The named disc's faces. Throws a RangeError for a disc the index does not hold. */
export function hudDiscFaces(id: string): HudDiscFaces {
  const disc = Object.hasOwn(HUD_DISCS, id) ? HUD_DISCS[id] : undefined;
  if (!disc) {
    throw new RangeError(`Unknown HUD disc: ${id}`);
  }
  return disc;
}
