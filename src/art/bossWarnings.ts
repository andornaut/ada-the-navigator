import { clamp01 } from "@andornaut/game-kit/runtime/numbers";

import { BOSS_MOVES, type BossMoveKind } from "../data/bossMoves.ts";
import type { JetLayer } from "./shipJets.ts";

/** What a boss's drawing reads of its move: the phase and the seconds spent in it. */
interface DrawnMove {
  readonly kind: BossMoveKind;
  readonly phase: string;
  readonly spent: number;
}

/** The engine flare of a move's warning (art/heavies.md "Engine flare"). */
const FLARE = {
  colours: { core: 0xfff3dc, outer: 0xff9a5c },
  /** Multiples of the full-speed jet's length: the swing's ends, and the steady one. */
  length: { least: 1.3, most: 1.8, steady: 1.6 },
  pulses: 3,
  returnSeconds: 0.2,
  riseSeconds: 0.15,
  width: 1.25,
} as const;

/** Going dark's opacities (art/heavies.md "Going dark"). */
const DARK = {
  shimmer: { least: 0.3, most: 0.6, steady: 0.45, swings: 1.5 },
  warning: { dips: 3, least: 0.45, steady: 0.6 },
} as const;

/** A smooth swing from 0 to 1 and back, `turns` times over `share` from 0 to 1. */
const swing = (share: number, turns: number): number =>
  (1 - Math.cos(2 * Math.PI * turns * share)) / 2;

/**
 * The flare's length as a multiple of the full-speed jet's, or null outside a warning and the
 * return from it.
 */
export function flareLength(move: DrawnMove | undefined, reducedMotion: boolean): number | null {
  if (!move || move.kind === "goDark") {
    return null;
  }
  const { least, most, steady } = FLARE.length;
  const { spent } = move;
  if (move.phase === "warn") {
    const from = reducedMotion ? steady : least;
    if (spent < FLARE.riseSeconds) {
      return 1 + ((from - 1) * spent) / FLARE.riseSeconds;
    }
    const share = clamp01(
      (spent - FLARE.riseSeconds) / (BOSS_MOVES.warningSeconds - FLARE.riseSeconds),
    );
    return reducedMotion ? steady : least + (most - least) * swing(share, FLARE.pulses - 0.5);
  }
  if (move.phase === "go" && spent < FLARE.returnSeconds) {
    const from = reducedMotion ? steady : most;
    return from + ((1 - from) * spent) / FLARE.returnSeconds;
  }
  return null;
}

/** A craft's jet layers in the flare's colours, at `length` times the full-speed jet. */
export function flareLayers(layers: readonly JetLayer[], length: number): JetLayer[] {
  return layers.map((layer, index) => {
    const colour = index === 0 ? FLARE.colours.outer : FLARE.colours.core;
    return {
      colors: [colour, colour] as const,
      length: layer.length * length,
      ...(layer.name === undefined ? {} : { name: layer.name }),
      width: layer.width * FLARE.width,
    };
  });
}

/** The opacity of a boss as it goes dark and comes back, 1 for any other. */
export function darkOpacity(move: DrawnMove | undefined, reducedMotion: boolean): number {
  if (move?.kind !== "goDark") {
    return 1;
  }
  const { shimmer, warning } = DARK;
  const { spent } = move;
  const faded = clamp01(spent / BOSS_MOVES.fadeSeconds);
  switch (move.phase) {
    case "warn": {
      const share = clamp01(spent / BOSS_MOVES.warningSeconds);
      return reducedMotion
        ? 1 - (1 - warning.steady) * share
        : 1 - (1 - warning.least) * swing(share, warning.dips);
    }
    case "fadeOut":
      return (reducedMotion ? warning.steady : 1) * (1 - faded);
    case "dark":
      return 0;
    case "shimmer":
      return reducedMotion
        ? shimmer.steady
        : shimmer.least +
            (shimmer.most - shimmer.least) *
              swing(clamp01(spent / BOSS_MOVES.shimmerSeconds), shimmer.swings);
    case "fadeIn": {
      const from = reducedMotion ? shimmer.steady : shimmer.most;
      return from + (1 - from) * faded;
    }
    default:
      return 1;
  }
}
