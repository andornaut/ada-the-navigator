import {
  asRecord,
  isFiniteNumber,
  isFraction,
  isNonEmptyString,
  isNonnegative,
  isPositive,
} from "@andornaut/game-kit/runtime/json";

import type { TrailRules } from "../data/featureTrails.ts";
import type { TrailLayout } from "../model/index.ts";
import {
  armMarks,
  type FeatureArt,
  type FeaturePart,
  lookalikeLine,
  onLine,
} from "./featureMesh.ts";
import { type MeshSprite, meshSprites, type SheetSprite, spritePart } from "./spriteMesh.ts";
import type { VectorSheet } from "./svg/sheet.ts";

// The spent rocks that lead to the mining hub (art/feature-trails.md, Spent rocks): sprites of one
// sheet at places along a trail, each drawn whole or not at all.

export interface SpentRock {
  /** The density at which it shows. */
  readonly from: number;
  /** Its index in `sprites`. */
  readonly sprite: number;
  readonly x: number;
  readonly y: number;
}

export interface SpentRocksArt {
  readonly patch: {
    readonly length: number;
    readonly rocks: readonly SpentRock[];
    readonly width: number;
  };
  readonly sprites: readonly string[];
  readonly trail: {
    /** No rock lies this near the hub's position. */
    readonly clear: number;
    readonly density: { readonly place: number; readonly tip: number };
    readonly length: number;
    readonly rocks: readonly SpentRock[];
    readonly width: number;
  };
}

/** Tuples `[x, y, from, sprite]`. */
function readRocks(sprites: number, value: unknown): SpentRock[] | undefined {
  if (!Array.isArray(value)) {
    return undefined;
  }
  const rocks: SpentRock[] = [];
  for (const entry of value) {
    if (!Array.isArray(entry) || entry.length !== 4 || !entry.every(isFiniteNumber)) {
      return undefined;
    }
    const [x, y, from, sprite] = entry as [number, number, number, number];
    if (!isFraction(from) || !Number.isInteger(sprite) || sprite < 0 || sprite >= sprites) {
      return undefined;
    }
    rocks.push({ from, sprite, x, y });
  }
  return rocks;
}

/** The rocks' data file, version 1, or undefined to draw none. */
export function readSpentRocksArt(value: unknown): SpentRocksArt | undefined {
  const root = asRecord(value);
  const patch = asRecord(root?.patch);
  const trail = asRecord(root?.trail);
  const density = asRecord(trail?.density);
  if (
    root?.version !== 1 ||
    !Array.isArray(root.sprites) ||
    !root.sprites.every(isNonEmptyString) ||
    !isPositive(trail?.length) ||
    !isPositive(trail.width) ||
    !isNonnegative(trail.clear) ||
    !isFraction(density?.tip) ||
    !isFraction(density.place) ||
    !isPositive(patch?.length) ||
    !isPositive(patch.width)
  ) {
    return undefined;
  }
  const { sprites } = root;
  const onTrail = readRocks(sprites.length, trail.rocks);
  const inPatch = readRocks(sprites.length, patch.rocks);
  return onTrail && inPatch
    ? {
        patch: { length: patch.length, rocks: inPatch, width: patch.width },
        sprites,
        trail: {
          clear: trail.clear,
          density: { place: density.place, tip: density.tip },
          length: trail.length,
          rocks: onTrail,
          width: trail.width,
        },
      }
    : undefined;
}

function trailPart(
  { clear, density, length, rocks }: SpentRocksArt["trail"],
  rules: TrailRules,
  sprites: readonly MeshSprite[],
  trail: TrailLayout["trails"][number],
): FeaturePart {
  const placed = armMarks(density, length, rocks, rules, trail)
    .filter(({ density: at, mark }) => mark.x >= 0 && mark.x <= rules.armLength && at >= mark.from)
    .map(({ line, mark }) => ({ ...onLine(mark.y, line, mark.x), sprite: sprites[mark.sprite]! }))
    .filter(({ x, y }) => Math.hypot(x, y) >= clear);
  return spritePart(trail.place, placed, trail.id);
}

/** The rocks from their data file, their manifest's sprites and their sheet, or undefined. */
export function readSpentRocks(
  assets: readonly SheetSprite[],
  sheet: VectorSheet | undefined,
  value: unknown,
): FeatureArt | undefined {
  const art = readSpentRocksArt(value);
  const found = art?.sprites.map((id) => assets.find((asset) => asset.id === id));
  if (!art || !sheet || !found?.every((asset) => asset !== undefined)) {
    return undefined;
  }
  const sprites = meshSprites(sheet, found);
  return (
    sprites && {
      parts: (layout, rules) => [
        ...layout.trails.map((trail) => ({
          build: () => trailPart(art.trail, rules, sprites, trail),
          origin: trail.place,
        })),
        ...layout.lookalikes.map((lookalike) => ({
          build: () => {
            const line = lookalikeLine(lookalike);
            return spritePart(
              lookalike,
              art.patch.rocks.map(({ sprite, x, y }) => ({
                ...onLine(y, line, x),
                sprite: sprites[sprite]!,
              })),
            );
          },
          origin: lookalike,
        })),
      ],
    }
  );
}
