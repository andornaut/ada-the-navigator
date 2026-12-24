import { SCRAP_RULES } from "../data/featureTrails.ts";
import { scatterLayout } from "../model/index.ts";
import type { ScatterArt } from "./featureMesh.ts";
import { meshSprites, type SheetSprite, spritePart } from "./spriteMesh.ts";
import type { VectorSheet } from "./svg/sheet.ts";

/**
 * The torn plates round the salvagers' yard (art/feature-trails.md, Scrap scatter), from their
 * manifest's sprites and their sheet, or undefined without them.
 */
export function readHullScrap(
  assets: readonly SheetSprite[],
  sheet: VectorSheet | undefined,
): ScatterArt | undefined {
  const sprites = sheet && assets.length > 0 ? meshSprites(sheet, assets) : undefined;
  if (!sprites) {
    return undefined;
  }
  const sizes = sprites.map(({ bottom, left, right, top }) => ({
    height: bottom - top,
    width: right - left,
  }));
  return {
    scatter: (seed, { id, place }) =>
      spritePart(
        place,
        scatterLayout(SCRAP_RULES, seed, id, sizes).map(({ piece, x, y }) => ({
          sprite: sprites[piece]!,
          x,
          y,
        })),
        id,
      ),
  };
}
