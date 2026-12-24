import {
  asRecord,
  isFiniteNumber,
  isFraction,
  isHexColour,
  isPositive,
} from "@andornaut/game-kit/runtime/json";

// The smoke bank's data (art/feature-trails.md, Smoke bank): the wisps round a settlement, on an arm
// of the trail to it and in a lookalike. smokeMesh.ts turns it into geometry.

type Point = readonly [number, number];

/** A closed outline as a ribbon from tail to curl: the two sides' points at each rib. */
export type SmokeRibbon = readonly (readonly [Point, Point])[];

/** A wisp of length 1, from its tail at `x` 0 to its curl at `x` 1. */
export interface SmokeShape {
  readonly body: SmokeRibbon;
  readonly light: SmokeRibbon;
}

export interface SmokeWisp {
  /** The way its curl points, in radians. */
  readonly angle: number;
  /** The density at which it appears. */
  readonly from: number;
  readonly length: number;
  readonly shape: number;
  /** 1, or -1 to mirror it. */
  readonly side: number;
  /** Its middle. */
  readonly x: number;
  readonly y: number;
}

export interface SmokeArt {
  readonly bank: {
    readonly density: { readonly thinned: number; readonly whole: number };
    readonly radius: number;
    readonly thinSeconds: number;
    readonly wisps: readonly SmokeWisp[];
  };
  /** How much density past its `from` a wisp takes to show in full. */
  readonly fade: number;
  readonly patch: {
    readonly length: number;
    readonly width: number;
    readonly wisps: readonly SmokeWisp[];
  };
  readonly shapes: readonly SmokeShape[];
  readonly tones: { readonly body: string; readonly light: string };
  readonly trail: {
    readonly density: { readonly place: number; readonly tip: number };
    readonly length: number;
    readonly width: number;
    readonly wisps: readonly SmokeWisp[];
  };
}

/** An outline that runs up one side and back down the other, a point of each at every rib. */
function readRibbon(value: unknown): SmokeRibbon | undefined {
  if (
    !Array.isArray(value) ||
    value.length < 4 ||
    value.length % 2 > 0 ||
    !value.every(
      (point) => Array.isArray(point) && point.length === 2 && point.every(isFiniteNumber),
    )
  ) {
    return undefined;
  }
  const points = value as [number, number][];
  return points
    .slice(0, points.length / 2)
    .map((point, rib) => [point, points[points.length - 1 - rib]!]);
}

function readShape(value: unknown): SmokeShape | undefined {
  const shape = asRecord(value);
  const body = readRibbon(shape?.body);
  const light = readRibbon(shape?.light);
  return body && light ? { body, light } : undefined;
}

/** Tuples `[x, y, from, shape, length, angle, side]`. */
function readWisps(shapes: number, value: unknown): SmokeWisp[] | undefined {
  if (!Array.isArray(value)) {
    return undefined;
  }
  const wisps: SmokeWisp[] = [];
  for (const entry of value) {
    if (!Array.isArray(entry) || entry.length !== 7 || !entry.every(isFiniteNumber)) {
      return undefined;
    }
    const [x, y, from, shape, length, angle, side] = entry as [
      number,
      number,
      number,
      number,
      number,
      number,
      number,
    ];
    if (
      !isFraction(from) ||
      !Number.isInteger(shape) ||
      shape < 0 ||
      shape >= shapes ||
      !isPositive(length) ||
      Math.abs(side) !== 1
    ) {
      return undefined;
    }
    wisps.push({ angle, from, length, shape, side, x, y });
  }
  return wisps;
}

/** The smoke's data file, version 1, or undefined to draw none. */
export function readSmokeArt(value: unknown): SmokeArt | undefined {
  const root = asRecord(value);
  const bank = asRecord(root?.bank);
  const patch = asRecord(root?.patch);
  const tones = asRecord(root?.tones);
  const trail = asRecord(root?.trail);
  const inBank = asRecord(bank?.density);
  const onTrail = asRecord(trail?.density);
  if (
    root?.version !== 1 ||
    !Array.isArray(root.shapes) ||
    !isPositive(root.fade) ||
    !isPositive(bank?.radius) ||
    !isPositive(bank.thinSeconds) ||
    !isFraction(inBank?.whole) ||
    !isFraction(inBank.thinned) ||
    !isPositive(trail?.length) ||
    !isPositive(trail.width) ||
    !isFraction(onTrail?.tip) ||
    !isFraction(onTrail.place) ||
    !isPositive(patch?.length) ||
    !isPositive(patch.width) ||
    !isHexColour(tones?.body) ||
    !isHexColour(tones.light)
  ) {
    return undefined;
  }
  const shapes = root.shapes.map(readShape);
  const inBankWisps = readWisps(shapes.length, bank.wisps);
  const onTrailWisps = readWisps(shapes.length, trail.wisps);
  const patchWisps = readWisps(shapes.length, patch.wisps);
  if (
    !shapes.every((shape) => shape !== undefined) ||
    !inBankWisps ||
    !onTrailWisps ||
    !patchWisps
  ) {
    return undefined;
  }
  return {
    bank: {
      density: { thinned: inBank.thinned, whole: inBank.whole },
      radius: bank.radius,
      thinSeconds: bank.thinSeconds,
      wisps: inBankWisps,
    },
    fade: root.fade,
    patch: { length: patch.length, width: patch.width, wisps: patchWisps },
    shapes,
    tones: { body: tones.body, light: tones.light },
    trail: {
      density: { place: onTrail.place, tip: onTrail.tip },
      length: trail.length,
      width: trail.width,
      wisps: onTrailWisps,
    },
  };
}
