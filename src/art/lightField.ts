import { hexColour } from "@andornaut/game-kit/runtime/colour";
import { asRecord, isHexColour, isPositive } from "@andornaut/game-kit/runtime/json";
import { opaqueBounds } from "@andornaut/game-kit/runtime/opaqueBounds";

import GALAXIES_FILE from "../../public/art/galaxies.json" with { type: "json" };
import { byGalaxy } from "../data/galaxies.ts";
import type { GalaxyNumber, Vec } from "../data/types.ts";
import { type JetLayer, readJetLayers } from "./shipJets.ts";
import type { EffectShape } from "./weaponEffects.ts";

// Art's light-field rule (art/galaxies.md "Light fields"): in every galaxy, light field or
// Phantom's dark one, play objects sit in ink keylines, effects draw over ink edges and the
// outermost glows turn to ink. Home and the base field draw none of it. Widths are logical px.

export interface LightField {
  /** The wider keyline destinations take, and the keylined kinds that are destinations. */
  readonly destinationKeyline: { readonly kinds: readonly string[]; readonly width: number };
  readonly effects: readonly string[];
  readonly holodiskBeacon: string;
  readonly hudOutline: number;
  readonly ink: number;
  /**
   * Whether a keylined craft's drawn jets join its keyline silhouette, and the kinds whose jets
   * stay outside it.
   */
  readonly jetKeyline: { readonly exempt: readonly string[]; readonly join: boolean };
  /** Every enemy's jet layers; Ada's plumes keep their one palette in every galaxy. */
  readonly jets: { readonly enemy: readonly JetLayer[] };
  readonly keyline: number;
  readonly keylined: readonly string[];
  /** The outline width around each threat mark: ink on a light field, `DARK_FIELD`'s on a dark one. */
  readonly markerOutline: number;
  /** Ada's Phaser: its amber band and outer bloom disc grow by `edge` px in the field edge. */
  readonly phaser: { readonly edge: number };
  readonly shotEdge: number;
}

const names = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((entry) => typeof entry === "string");
const colour = (value: unknown): number | undefined =>
  isHexColour(value) ? hexColour(value) : undefined;

/** Validates galaxies.json's `lightField`; undefined if any part is missing or malformed. */
export function readLightField(value: unknown): LightField | undefined {
  const rule = asRecord(asRecord(value)?.lightField);
  const phaser = asRecord(rule?.phaser);
  const jets = asRecord(rule?.jets);
  const outline = asRecord(rule?.hudOutline);
  const destination = asRecord(rule?.destinationKeyline);
  const jetKeyline = asRecord(rule?.jetKeyline);
  const ink = colour(rule?.ink);
  const enemy = readJetLayers(jets?.enemy);
  if (
    !rule ||
    ink === undefined ||
    !enemy ||
    !isPositive(rule.keyline) ||
    !isPositive(rule.shotEdge) ||
    !isPositive(rule.markerOutline) ||
    !isPositive(outline?.width) ||
    !isPositive(destination?.width) ||
    !names(destination?.kinds) ||
    typeof jetKeyline?.join !== "boolean" ||
    !names(jetKeyline.exempt) ||
    !names(rule.keylined) ||
    !names(rule.effects) ||
    typeof rule.holodiskBeacon !== "string" ||
    !isPositive(phaser?.edge)
  ) {
    return undefined;
  }
  return {
    destinationKeyline: { kinds: destination.kinds, width: destination.width },
    effects: rule.effects,
    holodiskBeacon: rule.holodiskBeacon,
    hudOutline: outline.width,
    ink,
    jetKeyline: { exempt: jetKeyline.exempt, join: jetKeyline.join },
    jets: { enemy },
    keyline: rule.keyline,
    keylined: rule.keylined,
    markerOutline: rule.markerOutline,
    phaser: { edge: phaser.edge },
    shotEdge: rule.shotEdge,
  };
}

/**
 * The topmost row of straight RGBA `data` (`width` by `height`) whose alpha is at least
 * `threshold` (0 to 1), or `height` when none is.
 */
export function alphaTopRow(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  threshold: number,
): number {
  const least = threshold * 255;
  return (
    opaqueBounds(width, height, (column, row) => data[4 * (row * width + column) + 3]! >= least)
      ?.top ?? height
  );
}

/** Whether a keylined kind's drawn jets join its keyline silhouette (`jetKeyline`). */
export function joinsJets(rule: LightField, kind: string): boolean {
  return (
    rule.jetKeyline.join && rule.keylined.includes(kind) && !rule.jetKeyline.exempt.includes(kind)
  );
}

/** Destinations use their wider outline; Ada takes a quarter width round her hull and plumes. */
export function keylineWidth(rule: LightField, kind: string): number {
  if (kind === "ship") {
    return rule.keyline / 4;
  }
  return rule.destinationKeyline.kinds.includes(kind)
    ? rule.destinationKeyline.width
    : rule.keyline;
}

/** The galaxies whose tint is light, from galaxies.json's map by stable galaxy id. */
export function readLightGalaxies(value: unknown): ReadonlySet<GalaxyNumber> {
  const light = byGalaxy(
    (entry) => asRecord(asRecord(entry)?.tint)?.light === true,
    asRecord(value)?.galaxies,
  );
  return new Set([...(light ?? [])].filter(([, isLight]) => isLight).map(([galaxy]) => galaxy));
}

function required(rule: LightField | undefined): LightField {
  if (!rule) {
    throw new Error("public/art/galaxies.json has no valid lightField");
  }
  return rule;
}

export const LIGHT_FIELD: LightField = required(readLightField(GALAXIES_FILE));

/**
 * Art's dark-field rule (art/galaxies.md "Dark fields"): on a field without `tint.light` (the base
 * field, Bank and Phantom) every threat mark takes this outline colour in place of the ink one, at
 * the light field's `markerOutline` width.
 */
export interface DarkField {
  readonly markerOutline: number;
}

/** Validates galaxies.json's `darkField`; undefined if it is missing or malformed. */
export function readDarkField(value: unknown): DarkField | undefined {
  const markerOutline = colour(asRecord(asRecord(value)?.darkField)?.markerOutline);
  return markerOutline === undefined ? undefined : { markerOutline };
}

function requiredDark(rule: DarkField | undefined): DarkField {
  if (!rule) {
    throw new Error("public/art/galaxies.json has no valid darkField");
  }
  return rule;
}

export const DARK_FIELD: DarkField = requiredDark(readDarkField(GALAXIES_FILE));

/**
 * Whether a flight's galaxy has a light field, from the light galaxies of the field data in use;
 * home and the base field are dark.
 */
export function lightGalaxy(
  light: ReadonlySet<GalaxyNumber>,
  galaxy: GalaxyNumber | null | undefined,
): boolean {
  return galaxy !== null && galaxy !== undefined && light.has(galaxy);
}

/**
 * The foreground edge of a flight's galaxy: Art's ink in every galaxy, light field or dark
 * (Phantom); home and the base field draw none.
 */
export function foregroundEdge(galaxy: GalaxyNumber | null | undefined): number | undefined {
  return galaxy === null || galaxy === undefined ? undefined : LIGHT_FIELD.ink;
}

/** Art's keyline source: the pixels at this alpha or more, so the keyline edge stays crisp. */
export const KEYLINE_ALPHA = 0.5;

/**
 * Threshold the ink mask in place and bound it with one clear texel for linear filtering.
 * An empty mask needs only a single transparent texel.
 */
export function thresholdSilhouette(
  ink: number,
  threshold: number,
  { data, height, width }: Pick<ImageData, "data" | "height" | "width">,
): { height: number; width: number; x: number; y: number } {
  const cut = threshold * 255;
  const red = (ink >> 16) & 255;
  const green = (ink >> 8) & 255;
  const blue = ink & 255;
  let left = width;
  let top = height;
  let right = 0;
  let bottom = 0;
  let index = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++, index += 4) {
      const solid = data[index + 3]! >= cut;
      data[index] = red;
      data[index + 1] = green;
      data[index + 2] = blue;
      data[index + 3] = solid ? 255 : 0;
      if (solid) {
        left = Math.min(left, x);
        top = Math.min(top, y);
        right = Math.max(right, x + 1);
        bottom = y + 1;
      }
    }
  }
  if (bottom === 0) {
    return { height: 1, width: 1, x: 0, y: 0 };
  }
  const x = Math.max(0, left - 1);
  const y = Math.max(0, top - 1);
  return { height: Math.min(height, bottom + 1) - y, width: Math.min(width, right + 1) - x, x, y };
}

/**
 * A blast's ink edges on a light field: its ring stroke 2 `grow` wider on the same path, and its
 * flash's outermost burst grown by `grow`, each at its shape's alpha. The inner line and the
 * debris take none.
 */
export function blastEdges(
  ink: number,
  grow: number,
  shapes: readonly EffectShape[],
): EffectShape[] {
  const rings = shapes.filter((shape) => shape.kind === "ellipse" && shape.part === "ring");
  const flash = shapes.find((shape) => shape.kind === "polygon" && shape.part === "flash");
  return inkEdges(ink, grow, flash ? [...rings, flash] : rings);
}

/** The ink keyline's eight offsets: a square kernel `grow` px wide. */
export function keylineOffsets(grow: number): readonly Vec[] {
  const offsets: Vec[] = [];
  for (const y of [-grow, 0, grow]) {
    for (const x of [-grow, 0, grow]) {
      if (x !== 0 || y !== 0) {
        offsets.push({ x, y });
      }
    }
  }
  return offsets;
}

const along = (from: Vec, to: Vec, by: number): Vec => {
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  return length === 0
    ? from
    : { x: from.x + ((from.x - to.x) / length) * by, y: from.y + ((from.y - to.y) / length) * by };
};

/**
 * Ink shapes to draw beneath effect shapes, each at its shape's alpha: a stroke 2 `grow` wider on
 * the same path, a filled shape grown by `grow` (a polygon's edges stroked 2 `grow` wide with
 * round ends, so its corners round over the square kernel's by under a pixel).
 */
export function inkEdges(ink: number, grow: number, shapes: readonly EffectShape[]): EffectShape[] {
  const edges: EffectShape[] = [];
  for (const shape of shapes) {
    switch (shape.kind) {
      case "disc":
        edges.push({ ...shape, colour: ink, radius: shape.radius + grow });
        break;
      case "ellipse":
        edges.push(
          shape.stroke === undefined
            ? {
                ...shape,
                colour: ink,
                halfHeight: shape.halfHeight + grow,
                halfWidth: shape.halfWidth + grow,
              }
            : { ...shape, colour: ink, stroke: shape.stroke + 2 * grow },
        );
        break;
      case "line":
        edges.push({ ...shape, colour: ink, width: shape.width + 2 * grow });
        break;
      case "polygon":
        edges.push({ ...shape, colour: ink });
        shape.points.forEach((from, index) => {
          edges.push({
            alpha: shape.alpha,
            colour: ink,
            from,
            kind: "line",
            round: true,
            to: shape.points[(index + 1) % shape.points.length]!,
            width: 2 * grow,
          });
        });
        break;
      case "taper":
        edges.push({
          ...shape,
          colour: ink,
          head: {
            ...shape.head,
            at: along(shape.head.at, shape.tail.at, grow),
            width: shape.head.width + 2 * grow,
          },
          tail: {
            ...shape.tail,
            at: along(shape.tail.at, shape.head.at, grow),
            width: shape.tail.width + 2 * grow,
          },
        });
        break;
    }
  }
  return edges;
}
