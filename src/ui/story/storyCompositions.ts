import { asRecord, isFiniteNumber, isPositive } from "@andornaut/game-kit/runtime/json";
import { rectContains } from "@andornaut/game-kit/runtime/rect";

import { STORY_BACKGROUND } from "../layout/index.ts";
import type { ArtAsset, StoryOverlay, StorySourceRect } from "./storyArt.ts";

interface CompositionAsset extends ArtAsset {
  readonly displayHeight: number;
  readonly displayWidth: number;
  readonly height: number;
  readonly pixelRatio: 2;
  readonly width: number;
}

// A scene canvas: Art's story height, and at least its width; the house cutaway is wider.
const wideCanvas = (width: unknown, height: unknown): boolean =>
  height === STORY_BACKGROUND.height &&
  typeof width === "number" &&
  Number.isInteger(width) &&
  width >= STORY_BACKGROUND.width;

// A subject's columns: none, or left before right within the canvas width; null when invalid.
function readColumns(
  subject: Record<string, unknown>,
  width: number,
): { readonly left?: number; readonly right?: number } | null {
  const { left, right } = subject;
  if (left === undefined && right === undefined) {
    return {};
  }
  return isFiniteNumber(left) &&
    isFiniteNumber(right) &&
    left >= 0 &&
    left < right &&
    right <= width
    ? { left, right }
    : null;
}

function readAsset(value: unknown): CompositionAsset | undefined {
  const asset = asRecord(value);
  if (
    !asset ||
    typeof asset.id !== "string" ||
    !asset.id ||
    typeof asset.path !== "string" ||
    !asset.path.startsWith("/art/") ||
    !isPositive(asset.width) ||
    !isPositive(asset.height) ||
    !Number.isInteger(asset.width) ||
    !Number.isInteger(asset.height) ||
    asset.pixelRatio !== 2 ||
    asset.displayWidth !== asset.width / 2 ||
    asset.displayHeight !== asset.height / 2
  ) {
    return undefined;
  }
  return asset as unknown as CompositionAsset;
}

/** Encoded sheet coordinates, before the common logical-scene transform. */
export function validStorySourceRect(
  sheet: { readonly height: number; readonly width: number },
  rect: StorySourceRect,
): boolean {
  return (
    [rect.x, rect.y, rect.width, rect.height].every(Number.isInteger) &&
    rect.width > 0 &&
    rect.height > 0 &&
    rectContains({ x: 0, y: 0, ...sheet }, rect)
  );
}

/** Resolve one complete composition document into the existing story asset and overlay model. */
export function readStoryCompositionAssets(
  assets: readonly ArtAsset[],
  value: unknown,
): readonly ArtAsset[] | undefined {
  const root = asRecord(value);
  const canvas = asRecord(root?.canvas);
  const scenes = asRecord(root?.scenes);
  if (
    root?.version !== 1 ||
    !wideCanvas(canvas?.width, canvas?.height) ||
    !Array.isArray(root.assets) ||
    !scenes
  ) {
    return undefined;
  }
  const sources = root.assets.map(readAsset);
  if (sources.some((asset) => asset === undefined)) {
    return undefined;
  }
  const declared = new Map(sources.map((asset) => [asset!.id, asset!]));
  if (declared.size !== sources.length) {
    return undefined;
  }
  const resolved = new Map(assets.map((asset) => [asset.id, asset]));
  for (const source of declared.values()) {
    resolved.set(source.id, source);
  }
  for (const [id, value] of Object.entries(scenes)) {
    const scene = asRecord(value);
    const subject = asRecord(scene?.subject);
    const original = assets.find((asset) => asset.id === id);
    const base = typeof scene?.base === "string" ? declared.get(scene.base) : undefined;
    const columns = subject && readColumns(subject, base?.displayWidth ?? 0);
    if (
      !original ||
      !base ||
      !wideCanvas(base.displayWidth, base.displayHeight) ||
      !Array.isArray(scene?.layers) ||
      !isFiniteNumber(subject?.top) ||
      !isFiniteNumber(subject.bottom) ||
      subject.top < 0 ||
      subject.bottom <= subject.top ||
      subject.bottom > base.displayHeight ||
      !columns
    ) {
      return undefined;
    }
    const overlays: string[] = [];
    for (const [index, value] of scene.layers.entries()) {
      const layer = asRecord(value);
      const source = typeof layer?.asset === "string" ? declared.get(layer.asset) : undefined;
      const at = asRecord(layer?.atLogical);
      const rect = asRecord(layer?.sourceRect);
      if (
        !source ||
        !isFiniteNumber(at?.x) ||
        !isFiniteNumber(at.y) ||
        !isPositive(layer?.displayWidth) ||
        !isPositive(layer.displayHeight)
      ) {
        return undefined;
      }
      const sourceRect = (rect ?? {
        height: source.height,
        width: source.width,
        x: 0,
        y: 0,
      }) as unknown as StorySourceRect;
      if (
        (layer.sourceRect !== undefined && !rect) ||
        !validStorySourceRect(source, sourceRect) ||
        layer.displayWidth !== sourceRect.width / 2 ||
        layer.displayHeight !== sourceRect.height / 2
      ) {
        return undefined;
      }
      const overlayId = `${id}:layer:${index}`;
      if (resolved.has(overlayId)) {
        return undefined;
      }
      overlays.push(overlayId);
      resolved.set(overlayId, {
        at: { x: at.x, y: at.y },
        displayHeight: layer.displayHeight,
        displayWidth: layer.displayWidth,
        height: source.height,
        id: overlayId,
        path: source.path,
        sourceRect,
        width: source.width,
      });
    }
    resolved.set(id, {
      ...original,
      displayHeight: base.displayHeight,
      displayWidth: base.displayWidth,
      overlays,
      path: base.path,
      subject: { bottom: subject.bottom, ...columns, top: subject.top },
    });
  }
  return [...resolved.values()];
}

/** Crop the encoded sheet inside the existing overlay box, before the shared scene transform. */
export function storyOverlayCrop(source: StoryOverlay["source"]): {
  readonly backgroundPosition: string;
  readonly backgroundSize: string;
} {
  if (!source) {
    return { backgroundPosition: "0 0", backgroundSize: "100% 100%" };
  }
  const { height, rect, width } = source;
  const x = width === rect.width ? 0 : (100 * rect.x) / (width - rect.width);
  const y = height === rect.height ? 0 : (100 * rect.y) / (height - rect.height);
  return {
    backgroundPosition: `${x}% ${y}%`,
    backgroundSize: `${(100 * width) / rect.width}% ${(100 * height) / rect.height}%`,
  };
}
