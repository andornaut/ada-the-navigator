import type { Vec } from "../data/types.ts";
import {
  endQuads,
  type FeatureFrame,
  type FeaturePart,
  inView,
  listQuad,
  quadList,
  screenX,
  screenY,
  VERTEX,
} from "./featureMesh.ts";
import type { VectorSheet } from "./svg/sheet.ts";

// Sprites of one sheet that lie still on the field, as one mesh over the sheet's texture: each stands
// upright on its pivot, whole, and a frame lists those in view.

/** A manifest's sprite, as the sheets' producers write it. */
export interface SheetSprite {
  readonly displayHeight?: number;
  readonly displayWidth?: number;
  readonly height: number;
  readonly id: string;
  readonly path: string;
  readonly pivot?: Vec;
  readonly width: number;
}

/** A sprite as a mesh draws it: its box about its pivot in screen px, and its texture coordinates. */
export interface MeshSprite {
  readonly bottom: number;
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly u0: number;
  readonly u1: number;
  readonly v0: number;
  readonly v1: number;
}

/** The sprites where their sheet holds them, or undefined when it lacks one. */
export function meshSprites(
  sheet: VectorSheet,
  sprites: readonly SheetSprite[],
): MeshSprite[] | undefined {
  const { size } = sheet;
  const read = sprites.map((sprite): MeshSprite | undefined => {
    const box = sheet.box(sprite.id);
    if (!box || box.width !== sprite.width || box.height !== sprite.height) {
      return undefined;
    }
    const { displayHeight = sprite.height, displayWidth = sprite.width } = sprite;
    const pivot = sprite.pivot ?? { x: 0.5, y: 0.5 };
    return {
      bottom: (1 - pivot.y) * displayHeight,
      left: -pivot.x * displayWidth,
      right: (1 - pivot.x) * displayWidth,
      top: -pivot.y * displayHeight,
      u0: box.x / size.width,
      u1: (box.x + box.width) / size.width,
      // The coordinate runs up, as WebGL reads it.
      v0: 1 - box.y / size.height,
      v1: 1 - (box.y + box.height) / size.height,
    };
  });
  return read.every((sprite) => sprite !== undefined) ? read : undefined;
}

/** A part of still sprites, each at `x` and `y` world units from its origin. */
export function spritePart(
  origin: Vec,
  placed: readonly (Vec & { readonly sprite: MeshSprite })[],
  id?: string,
): FeaturePart {
  const vertices = new Float32Array(placed.length * 4 * VERTEX);
  let reach = 0;
  for (const [index, { sprite, x, y }] of placed.entries()) {
    const sx = screenX({ x, y });
    const sy = screenY({ x, y });
    const { bottom, left, right, top, u0, u1, v0, v1 } = sprite;
    vertices.set(
      [
        [sx + left, sy + top, u0, v0],
        [sx + left, sy + bottom, u0, v1],
        [sx + right, sy + top, u1, v0],
        [sx + right, sy + bottom, u1, v1],
      ].flat(),
      index * 4 * VERTEX,
    );
    const size = Math.max(-left, right) + 2 * Math.max(-top, bottom);
    reach = Math.max(reach, Math.hypot(x, y) + size);
  }
  const fill = (frame: FeatureFrame) => {
    part.quads = 0;
    for (let first = 0; first < placed.length * 4; first += 4) {
      const from = first * VERTEX;
      const to = from + 3 * VERTEX;
      if (inView(vertices[to + 1]!, frame, vertices[from]!, vertices[to]!, vertices[from + 1]!)) {
        listQuad(first, part);
      }
    }
    endQuads(part);
  };
  const part: FeaturePart = {
    ...quadList(placed.length, placed.length * 4),
    fill,
    ...(id === undefined ? {} : { id }),
    origin,
    reach,
    vertices,
  };
  return part;
}
