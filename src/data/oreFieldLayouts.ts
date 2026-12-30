import {
  asRecord,
  isFiniteNumber,
  isFinitePair,
  isHexColour,
  isPositive,
} from "@andornaut/game-kit/runtime/json";

import ORE_FIELD from "../../public/art/cartwheel/ore-field.json" with { type: "json" };
import { ASTEROID_ART } from "./asteroidCatalog.ts";

/** One rock of an ore field layout: Art's rock, its rest position and its start spin frame. */
export interface OreFieldRock {
  /** The layout's rock id: a medium or large plain asteroid in asteroids.json. */
  readonly asteroid: string;
  readonly frame: number;
  readonly position: { readonly x: number; readonly y: number };
}

export interface OreFieldVariant {
  readonly id: string;
  /** One realization of this family for each supported rock count. */
  readonly layouts: ReadonlyMap<number, readonly OreFieldRock[]>;
}

export interface OreFieldLayouts {
  readonly count: readonly [number, number];
  readonly gap: number;
  readonly radius: number;
  /** Stable data order used by the independent seeded family selection. */
  readonly variants: readonly OreFieldVariant[];
}

/** The plain rocks an ore field places: Art's medium and large asteroids. */
const shapes = new Map(
  ASTEROID_ART.asteroids
    .filter((shape) => shape.size === "medium" || shape.size === "large")
    .map((shape) => [shape.id, shape]),
);

const readRock = (value: unknown): OreFieldRock => {
  const rock = asRecord(value);
  const asteroid = String(rock?.id);
  const shape = shapes.get(asteroid);
  const position = rock?.position;
  if (
    !shape ||
    !Array.isArray(position) ||
    position.length !== 2 ||
    !position.every(isFiniteNumber) ||
    !Number.isSafeInteger(rock!.frame) ||
    (rock!.frame as number) < 0 ||
    (rock!.frame as number) >= shape.frames.length
  ) {
    throw new Error(`ore-field.json: rock ${String(rock?.id)} does not read`);
  }
  return {
    asteroid,
    frame: rock!.frame as number,
    position: { x: position[0] as number, y: position[1] as number },
  };
};

/** Art's version 2 families, each with a complete set of supported count realizations. */
export function readOreFieldLayouts(value: unknown): OreFieldLayouts {
  const root = asRecord(value);
  const counts = root?.count;
  if (
    root?.version !== 2 ||
    !isFiniteNumber(root.radius) ||
    root.radius <= 0 ||
    !isFiniteNumber(root.gap) ||
    root.gap < 0 ||
    !Array.isArray(counts) ||
    counts.length !== 2 ||
    !counts.every((count) => Number.isSafeInteger(count) && count > 0) ||
    counts[0] > counts[1] ||
    !Array.isArray(root.variants) ||
    root.variants.length === 0
  ) {
    throw new Error("public/art/cartwheel/ore-field.json does not read as version 2");
  }
  const count = counts as [number, number];
  const gap = root.gap;
  const radius = root.radius;
  const variants: OreFieldVariant[] = [];
  const ids = new Set<string>();
  for (const entry of root.variants as unknown[]) {
    const variant = asRecord(entry);
    if (
      typeof variant?.id !== "string" ||
      !variant.id.trim() ||
      ids.has(variant.id) ||
      !Array.isArray(variant.layouts)
    ) {
      throw new Error("ore-field.json: invalid or duplicate family");
    }
    ids.add(variant.id);
    const layouts = new Map<number, readonly OreFieldRock[]>();
    for (const entry of variant.layouts as unknown[]) {
      const layout = asRecord(entry);
      const rocks = Array.isArray(layout?.rocks) ? (layout.rocks as unknown[]).map(asRecord) : [];
      if (
        !isFiniteNumber(layout?.count) ||
        !Number.isSafeInteger(layout.count) ||
        layout.count < count[0] ||
        layout.count > count[1] ||
        rocks.length !== layout.count ||
        layouts.has(layout.count)
      ) {
        throw new Error("ore-field.json: a layout's rocks do not match its count");
      }
      const decoded = rocks.map(readRock);
      for (const [index, rock] of decoded.entries()) {
        const footprint = shapes.get(rock.asteroid)!.footprintRadius;
        if (
          Math.hypot(rock.position.x, rock.position.y) + footprint > radius + 1e-6 ||
          decoded
            .slice(index + 1)
            .some(
              (other) =>
                Math.hypot(rock.position.x - other.position.x, rock.position.y - other.position.y) -
                  footprint -
                  shapes.get(other.asteroid)!.footprintRadius <
                gap - 1e-6,
            )
        ) {
          throw new Error(`ore-field.json: ${variant.id} does not preserve field clearance`);
        }
      }
      layouts.set(layout.count, decoded);
    }
    if (layouts.size !== count[1] - count[0] + 1) {
      throw new Error(`ore-field.json: ${variant.id} lacks a supported count`);
    }
    variants.push({ id: variant.id, layouts });
  }
  return { count, gap, radius, variants };
}

/**
 * Art's ore rocks of a holding point (art/cartwheel-props.md "Holding points"), one layout for each
 * count, with the way to the hub toward -X.
 */
export function readHoldingLayouts(value: unknown): readonly (readonly OreFieldRock[])[] {
  const holding = asRecord(asRecord(value)?.holding);
  const { count, layouts } = holding ?? {};
  if (!isFinitePair(count) || !Array.isArray(layouts) || layouts.length === 0) {
    throw new Error("ore-field.json: its holding points do not read");
  }
  return layouts.map((entry: unknown, index) => {
    const rocks = asRecord(entry)?.rocks;
    if (!Array.isArray(rocks) || rocks.length !== count[0] + index || rocks.length > count[1]) {
      throw new Error("ore-field.json: a holding point's rocks do not match its count");
    }
    return rocks.map(readRock);
  });
}

export const HOLDING_LAYOUTS = readHoldingLayouts(ORE_FIELD);

/** A range from its least to its greatest value. */
type Span = readonly [number, number];

/** The scenery rocks round an ore field (art/cartwheel-props.md "Dressing rocks"). */
export interface OreFieldDressing {
  readonly far: { readonly count: Span; readonly width: Span };
  readonly near: {
    readonly count: Span;
    /** World units from the field's centre. */
    readonly ring: Span;
    readonly tint: string;
    readonly width: Span;
  };
  /** World units from the field's centre that hold every rock. */
  readonly radius: number;
}

/** Art's scenery rules, `dressing` in ore-field.json. */
export function readOreFieldDressing(value: unknown): OreFieldDressing {
  const dressing = asRecord(asRecord(value)?.dressing);
  const far = asRecord(dressing?.far);
  const near = asRecord(dressing?.near);
  const span = (entry: unknown): entry is Span =>
    isFinitePair(entry) && entry[0] > 0 && entry[0] <= entry[1];
  if (
    !isPositive(dressing?.radius) ||
    !span(far?.count) ||
    !span(far.width) ||
    !span(near?.count) ||
    !span(near.ring) ||
    !span(near.width) ||
    !isHexColour(near.tint)
  ) {
    throw new Error("ore-field.json: its dressing does not read");
  }
  return {
    far: { count: far.count, width: far.width },
    near: { count: near.count, ring: near.ring, tint: near.tint, width: near.width },
    radius: dressing.radius,
  };
}

export const ORE_FIELD_DRESSING = readOreFieldDressing(ORE_FIELD);

export const ORE_FIELD_LAYOUTS = readOreFieldLayouts(ORE_FIELD);

/** One family's authored realization for a supported rock count. */
export function oreFieldLayout(variantId: string, count: number): readonly OreFieldRock[] {
  const variant = ORE_FIELD_LAYOUTS.variants.find((variant) => variant.id === variantId);
  const layout = variant?.layouts.get(count);
  if (!layout) {
    throw new Error(`No ore field layout for ${variantId} with ${count} rocks`);
  }
  return layout;
}
