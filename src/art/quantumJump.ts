import { asRecord, isFiniteNumber, isNonEmptyString } from "@andornaut/game-kit/runtime/json";
import { clamp01 } from "@andornaut/game-kit/runtime/numbers";

import type { Vec } from "../data/types.ts";
import { readShipHeadingContract, SHIP_HEADINGS } from "../model/index.ts";

// Art's quantum jump effect (art/quantum-jump.md): the data, the reduced-motion
// cross-fade and the shared canvas fit.

/** The arrival heading, the ship's display scale and the sheet of the tunnel's still. */
export interface Warp {
  readonly displayScale: number;
  readonly heading: number;
  readonly tunnel: string;
}

export type ReducedStep =
  | { readonly fromMs: number; readonly toMs: number; readonly show: ReducedScene }
  | {
      readonly crossFade: readonly [ReducedScene, ReducedScene];
      readonly fromMs: number;
      readonly toMs: number;
    };
export type ReducedScene = "source" | "still" | "destination";
export interface QuantumJump {
  readonly emergency: { readonly still: string };
  readonly reducedMotion: {
    readonly durationMs: number;
    /** The ship holds still until holdToMs, then cross-fades into the destination's by crossFadeToMs. */
    readonly ship: { readonly crossFadeToMs: number; readonly holdToMs: number };
    readonly steps: readonly ReducedStep[];
    readonly still: string;
  };
  readonly warp: Warp;
}

const SCENES: readonly ReducedScene[] = ["source", "still", "destination"];

function readWarp(value: unknown): Warp | undefined {
  const warp = asRecord(value);
  return warp &&
    Number.isInteger(warp.heading) &&
    (warp.heading as number) >= 0 &&
    (warp.heading as number) < SHIP_HEADINGS &&
    isFiniteNumber(warp.displayScale) &&
    isNonEmptyString(warp.tunnel)
    ? {
        displayScale: warp.displayScale,
        heading: warp.heading as number,
        tunnel: warp.tunnel,
      }
    : undefined;
}

function readReducedStep(value: unknown): ReducedStep | undefined {
  const step = asRecord(value);
  if (
    !step ||
    !isFiniteNumber(step.fromMs) ||
    !isFiniteNumber(step.toMs) ||
    step.toMs <= step.fromMs
  ) {
    return undefined;
  }
  if (SCENES.includes(step.show as ReducedScene)) {
    return { fromMs: step.fromMs, show: step.show as ReducedScene, toMs: step.toMs };
  }
  const fade = step.crossFade;
  return Array.isArray(fade) &&
    fade.length === 2 &&
    fade.every((scene) => SCENES.includes(scene as ReducedScene))
    ? {
        crossFade: [fade[0] as ReducedScene, fade[1] as ReducedScene],
        fromMs: step.fromMs,
        toMs: step.toMs,
      }
    : undefined;
}

/** Validate Art's quantum-jump.json version 1; anything malformed disables the effect. */
export function readQuantumJump(value: unknown): QuantumJump | undefined {
  const root = asRecord(value);
  const emergency = asRecord(root?.emergency);
  const reduced = asRecord(root?.reducedMotion);
  const reducedShip = asRecord(reduced?.ship);
  const warp = readWarp(root?.warp);
  if (
    !root ||
    root.version !== 1 ||
    !readShipHeadingContract(root.shipHeadings) ||
    !warp ||
    !isNonEmptyString(emergency?.still) ||
    !reduced ||
    !isFiniteNumber(reduced.durationMs) ||
    !isNonEmptyString(reduced.still) ||
    !Array.isArray(reduced.steps) ||
    !reducedShip ||
    !isFiniteNumber(reducedShip.holdToMs) ||
    !isFiniteNumber(reducedShip.crossFadeToMs) ||
    reducedShip.crossFadeToMs < reducedShip.holdToMs
  ) {
    return undefined;
  }
  const steps = (reduced.steps as unknown[]).map(readReducedStep);
  if (!steps.length || steps.some((step) => !step)) {
    return undefined;
  }
  return {
    emergency: { still: emergency!.still as string },
    reducedMotion: {
      durationMs: reduced.durationMs,
      ship: { crossFadeToMs: reducedShip.crossFadeToMs, holdToMs: reducedShip.holdToMs },
      steps: steps as ReducedStep[],
      still: reduced.still,
    },
    warp,
  };
}

/** An emergency cross-fade starts as the source begins to fade. */
export function emergencyStartMs(jump: QuantumJump): number {
  return (
    jump.reducedMotion.steps.find((step) => !("show" in step && step.show === "source"))?.fromMs ??
    0
  );
}

/** When the game may switch to the destination: as the still is first held. */
export function switchMs(jump: QuantumJump): number {
  const held = jump.reducedMotion.steps.find((step) => "show" in step && step.show === "still");
  return held?.fromMs ?? jump.reducedMotion.durationMs / 2;
}

/** Reduced motion: each scene's opacity at `ms`; null once the cross-fade is over. */
export function reducedWeights(
  jump: QuantumJump,
  ms: number,
): Readonly<Record<ReducedScene, number>> | null {
  if (ms >= jump.reducedMotion.durationMs) {
    return null;
  }
  const weights = { destination: 0, source: 0, still: 0 };
  const step =
    jump.reducedMotion.steps.find((entry) => ms >= entry.fromMs && ms < entry.toMs) ??
    jump.reducedMotion.steps.at(-1)!;
  if ("show" in step) {
    weights[step.show] = 1;
  } else {
    const t = clamp01((ms - step.fromMs) / (step.toMs - step.fromMs));
    weights[step.crossFade[0]] += 1 - t;
    weights[step.crossFade[1]] += t;
  }
  return weights;
}

/**
 * Reduced motion: the held ship's opacity at `ms`, the source's until holdToMs, then a linear
 * cross-fade into the destination's by crossFadeToMs.
 */
export function reducedShipWeights(
  jump: QuantumJump,
  ms: number,
): { readonly destination: number; readonly source: number } {
  const { crossFadeToMs, holdToMs } = jump.reducedMotion.ship;
  const t =
    ms <= holdToMs ? 0 : Math.min(1, (ms - holdToMs) / Math.max(1e-9, crossFadeToMs - holdToMs));
  return { destination: t, source: 1 - t };
}

/**
 * The storybook background rule the reduced-motion still follows: a canvas of `canvas` logical
 * px, centred on the view at scale `max(1, viewWidth / w, viewHeight / h)`. Returns its top-left
 * in view logical px and the scale.
 */
export function canvasFit(
  canvas: { width: number; height: number },
  view: { width: number; height: number },
): Vec & { scale: number } {
  const scale = Math.max(1, view.width / canvas.width, view.height / canvas.height);
  return {
    scale,
    x: (view.width - canvas.width * scale) / 2,
    y: (view.height - canvas.height * scale) / 2,
  };
}
