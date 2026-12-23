import {
  isFinitePair,
  isNonEmptyString,
  isNonnegative,
  isPositive,
} from "@andornaut/game-kit/runtime/json";
import { lerp } from "@andornaut/game-kit/runtime/numbers";
import { weightedPick } from "@andornaut/game-kit/runtime/random";

import { SCREEN } from "../../data/screen.ts";
import { hashUnit } from "../../lib/index.ts";
import { chunkItems, layerOrigin, viewRect, type Xy } from "./backdropField.ts";
export interface DecorationPolygon {
  readonly outer: readonly Xy[];
  readonly holes: readonly (readonly Xy[])[];
}
export interface DecorationBody {
  readonly id: string;
  readonly polygons: readonly DecorationPolygon[];
}
export interface DecorationSprite {
  readonly asset: string;
  readonly width: number;
  readonly height: number;
  readonly bodies?: readonly DecorationBody[];
}
export interface DecorationLayer {
  readonly chance: number;
  readonly chunk: Xy;
  readonly parallax: number;
  readonly salt: string;
  readonly scale: Xy;
  readonly rotation: Xy;
  readonly sprites: readonly DecorationSprite[];
  readonly sizes?: readonly { readonly scale: number; readonly weight: number }[];
}
export interface DecorationView extends DecorationSprite {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly rotation: number;
}
const object = (value: unknown): Record<string, unknown> =>
  value !== null && typeof value === "object" ? (value as Record<string, unknown>) : {};

function readRing(value: unknown): Xy[] | undefined {
  if (
    !Array.isArray(value) ||
    value.length < 3 ||
    !value.every((point) => isFinitePair(point) && point.every((n) => n >= 0 && n <= 1))
  ) {
    return undefined;
  }
  const ring = value as Xy[];
  const area = ring.reduce((sum, [x, y], index) => {
    const next = ring[(index + 1) % ring.length]!;
    return sum + x * next[1] - y * next[0];
  }, 0);
  return area === 0 ? undefined : ring;
}

function readBodies(value: unknown): DecorationBody[] | undefined {
  if (!Array.isArray(value) || !value.length) {
    return undefined;
  }
  const bodies: DecorationBody[] = [];
  for (const entry of value) {
    const { id, polygons } = object(entry);
    if (
      !isNonEmptyString(id) ||
      bodies.some((body) => body.id === id) ||
      !Array.isArray(polygons) ||
      !polygons.length
    ) {
      return undefined;
    }
    const parsed: DecorationPolygon[] = [];
    for (const polygon of polygons) {
      const data = object(polygon);
      const outer = readRing(data.outer);
      const holes = data.holes === undefined ? [] : data.holes;
      if (!outer || !Array.isArray(holes)) {
        return undefined;
      }
      const rings = holes.map(readRing);
      if (rings.some((ring) => ring === undefined)) {
        return undefined;
      }
      parsed.push({ holes: rings as Xy[][], outer });
    }
    bodies.push({ id, polygons: parsed });
  }
  return bodies;
}
/** Optional visual data fails independently of the galaxy's existing backdrop. */
export function readDecorations(value: unknown): DecorationLayer | undefined {
  const data = object(value);
  const { chance, chunk, parallax, rotation, salt, scale, sizes, sprites } = data;
  if (
    !isNonnegative(chance) ||
    chance > 1 ||
    !isFinitePair(chunk) ||
    !chunk.every(isPositive) ||
    !isNonnegative(parallax) ||
    parallax > 1 ||
    !isNonEmptyString(salt) ||
    !isFinitePair(scale) ||
    !scale.every(isPositive) ||
    scale[0] > scale[1] ||
    !isFinitePair(rotation) ||
    rotation[0] > rotation[1] ||
    !Array.isArray(sprites) ||
    !sprites.length
  ) {
    return undefined;
  }
  let parsedSizes: { scale: number; weight: number }[] | undefined;
  if (sizes !== undefined) {
    if (!Array.isArray(sizes) || !sizes.length) {
      return undefined;
    }
    parsedSizes = [];
    for (const entry of sizes) {
      const size = object(entry);
      if (!isPositive(size.scale) || !isPositive(size.weight)) {
        return undefined;
      }
      parsedSizes.push({ scale: size.scale, weight: size.weight });
    }
    if (!Number.isFinite(parsedSizes.reduce((sum, size) => sum + size.weight, 0))) {
      return undefined;
    }
  }
  const parsed: DecorationSprite[] = [];
  for (const entry of sprites) {
    const { asset, bodies, height, width } = object(entry);
    if (!isNonEmptyString(asset) || !isPositive(width) || !isPositive(height)) {
      return undefined;
    }
    const parsedBodies = bodies === undefined ? undefined : readBodies(bodies);
    if (bodies !== undefined && !parsedBodies) {
      return undefined;
    }
    parsed.push({ asset, height, width, ...(parsedBodies ? { bodies: parsedBodies } : {}) });
  }
  return {
    chance,
    chunk,
    parallax,
    rotation,
    salt,
    scale,
    sprites: parsed,
    ...(parsedSizes ? { sizes: parsedSizes } : {}),
  };
}

// A placed quad keeps its size and turn, so its body rings about its centre are worked out once
// and each frame only moves the screen. Each sprite's bodies keep at most this many placings.
const PLACED_LIMIT = 64;
interface PlacedPolygon extends DecorationPolygon {
  /** The outer ring's bounds, which hold every hole. */
  readonly high: Xy;
  readonly low: Xy;
}
const placedRings = new WeakMap<readonly DecorationBody[], Map<string, readonly PlacedPolygon[]>>();

/** The producer's normalized opaque polygons in logical px about the quad's centre. */
function decorationBodyPolygons(view: DecorationView): readonly PlacedPolygon[] {
  const bodies = view.bodies ?? [];
  let placed = placedRings.get(bodies);
  if (!placed) {
    placed = new Map();
    placedRings.set(bodies, placed);
  }
  const key = `${view.width},${view.height},${view.rotation}`;
  let polygons = placed.get(key);
  if (!polygons) {
    const angle = (view.rotation * Math.PI) / 180;
    const cosine = Math.cos(angle),
      sine = Math.sin(angle);
    const transform = ([x, y]: Xy): Xy => {
      const dx = (x - 0.5) * view.width,
        dy = (y - 0.5) * view.height;
      return [dx * cosine - dy * sine, dx * sine + dy * cosine];
    };
    polygons = bodies.flatMap((body) =>
      body.polygons.map(({ holes, outer }) => {
        const ring = outer.map(transform);
        const xs = ring.map(([x]) => x),
          ys = ring.map(([, y]) => y);
        return {
          high: [Math.max(...xs), Math.max(...ys)] as const,
          holes: holes.map((hole) => hole.map(transform)),
          low: [Math.min(...xs), Math.min(...ys)] as const,
          outer: ring,
        };
      }),
    );
    if (placed.size >= PLACED_LIMIT) {
      placed.clear();
    }
    placed.set(key, polygons);
  }
  return polygons;
}

function insideRing([x, y]: Xy, ring: readonly Xy[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i]!,
      b = ring[j]!;
    if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) {
      inside = !inside;
    }
  }
  return inside;
}

/** Whether the edge from a to b meets the rectangle from `low` to `high`. */
function edgeInRect(a: Xy, b: Xy, low: Xy, high: Xy): boolean {
  let enter = 0,
    leave = 1;
  for (const axis of [0, 1] as const) {
    const delta = b[axis] - a[axis];
    if (delta === 0) {
      if (a[axis] < low[axis] || a[axis] > high[axis]) {
        return false;
      }
    } else {
      const start = (low[axis] - a[axis]) / delta,
        end = (high[axis] - a[axis]) / delta;
      enter = Math.max(enter, Math.min(start, end));
      leave = Math.min(leave, Math.max(start, end));
      if (enter > leave) {
        return false;
      }
    }
  }
  return true;
}

/** Polygons combine by union; a transparent hole alone is not a visible encounter. */
export function decorationVisible(view: DecorationView): boolean {
  if (!view.bodies) {
    return true;
  }
  // The screen about the quad's centre, to meet the rings where they are kept.
  const low: Xy = [-view.x, -view.y];
  const high: Xy = [SCREEN.width - view.x, SCREEN.height - view.y];
  const corners: readonly Xy[] = [low, [high[0], low[1]], high, [low[0], high[1]]];
  return decorationBodyPolygons(view).some((polygon) => {
    const { holes, outer } = polygon;
    // A polygon whose bounds miss the screen is out, and one with a point of its outer ring on
    // the screen is in. Only the rest need the exact tests.
    if (
      polygon.high[0] < low[0] ||
      polygon.low[0] > high[0] ||
      polygon.high[1] < low[1] ||
      polygon.low[1] > high[1]
    ) {
      return false;
    }
    if (outer.some(([x, y]) => x >= low[0] && x <= high[0] && y >= low[1] && y <= high[1])) {
      return true;
    }
    if (
      corners.some(
        (point) => insideRing(point, outer) && !holes.some((hole) => insideRing(point, hole)),
      )
    ) {
      return true;
    }
    return [outer, ...holes].some((ring) =>
      ring.some((point, index) => edgeInRect(point, ring[(index + 1) % ring.length]!, low, high)),
    );
  });
}
/** Fixed distant art never enters the zoom-dependent SVG raster registry. */
export function decorationRasterSize(
  width: number,
  height: number,
):
  | {
      width: number;
      height: number;
    }
  | undefined {
  if (!isPositive(width) || !isPositive(height)) {
    return undefined;
  }
  const scale = Math.min(1, 1024 / Math.max(width, height));
  return {
    height: Math.max(1, Math.round(height * scale)),
    width: Math.max(1, Math.round(width * scale)),
  };
}
/** Seeded shared-texture quads, culled using their rotated display bounds. */
export function viewDecorations(
  backdrop: {
    readonly seed: number;
    readonly decorations?: DecorationLayer;
  },
  camera: Xy,
  view: Xy = [SCREEN.width, SCREEN.height],
): DecorationView[] {
  const layer = backdrop.decorations;
  if (!layer || !camera.every(Number.isFinite)) {
    return [];
  }
  const origin = layerOrigin(camera, layer.parallax);
  const radius =
    Math.max(...layer.sprites.map(({ height, width }) => Math.hypot(width, height) / 2)) *
    layer.scale[1] *
    Math.max(...(layer.sizes?.map((size) => size.scale) ?? [1]));
  const rect = viewRect(origin, view, [radius, radius]);
  const columns = Math.floor(rect[2] / layer.chunk[0]) - Math.floor(rect[0] / layer.chunk[0]) + 1;
  const rows = Math.floor(rect[3] / layer.chunk[1]) - Math.floor(rect[1] / layer.chunk[1]) + 1;
  // Invalid extreme recipes cannot turn a visual layer into unbounded chunk work.
  if (!Number.isFinite(radius) || columns * rows > 64) {
    return [];
  }
  const interpolate = (range: Xy, id: string, salt: string) =>
    lerp(range[0], range[1], hashUnit(backdrop.seed, id, `${layer.salt}-${salt}`));
  const out: DecorationView[] = [];
  for (const item of chunkItems(backdrop.seed, layer.salt, layer, rect)) {
    const sprite =
      layer.sprites[
        Math.floor(hashUnit(backdrop.seed, item.id, `${layer.salt}-sprite`) * layer.sprites.length)
      ]!;
    // weightedPick needs a size, so a layer without sizes keeps scale 1.
    const sizeScale = layer.sizes?.length
      ? weightedPick(
          () => hashUnit(backdrop.seed, item.id, `${layer.salt}-size`),
          layer.sizes,
          layer.sizes.map((size) => size.weight),
        ).scale
      : 1;
    const scale = interpolate(layer.scale, item.id, "scale") * sizeScale;
    const rotation = interpolate(layer.rotation, item.id, "rotation");
    const width = sprite.width * scale;
    const height = sprite.height * scale;
    const angle = (rotation * Math.PI) / 180;
    const rx = (Math.abs(width * Math.cos(angle)) + Math.abs(height * Math.sin(angle))) / 2;
    const ry = (Math.abs(width * Math.sin(angle)) + Math.abs(height * Math.cos(angle))) / 2;
    const x = item.x - origin[0] + SCREEN.width / 2;
    const y = item.y - origin[1] + SCREEN.height / 2;
    if (x + rx < 0 || x - rx > SCREEN.width || y + ry < 0 || y - ry > SCREEN.height) {
      continue;
    }
    const view = {
      asset: sprite.asset,
      height,
      id: item.id,
      rotation,
      width,
      x,
      y,
      ...(sprite.bodies ? { bodies: sprite.bodies } : {}),
    };
    if (decorationVisible(view)) {
      out.push(view);
    }
  }
  return out;
}
