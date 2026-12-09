import {
  isFiniteNumber,
  isFinitePair,
  isHexColour,
  isRecord,
} from "@andornaut/game-kit/runtime/json";

import { readShards, type ShardData } from "./destructionArt.ts";

const RECOLORS = ["garnet", "claim", "needle"] as const;
type Recolor = (typeof RECOLORS)[number];

interface ShardPalettePack {
  readonly core: ShardData;
  readonly forFamily: (family: "coral" | Recolor) => ShardData;
}

function list(value: unknown): value is readonly unknown[] {
  return Array.isArray(value);
}

function validPoints(value: unknown): boolean {
  if (!list(value) || value.length < 6 || value.length % 2 !== 0) {
    return false;
  }
  for (const point of value) {
    if (!isFiniteNumber(point)) {
      return false;
    }
  }
  return true;
}

function validShard(value: unknown): boolean {
  return (
    isRecord(value) &&
    (value.kind === "fleck" || value.kind === "hull" || value.kind === "part") &&
    [value.spin, value.jitter, value.distance, value.lift].every(isFiniteNumber)
  );
}

function readPolygonColors(
  headings: readonly unknown[],
  shardCount: number,
): Set<string> | undefined {
  const colors = new Set<string>();
  for (const [index, heading] of headings.entries()) {
    if (!isRecord(heading) || heading.index !== index || !list(heading.shards)) {
      return undefined;
    }
    for (const entry of heading.shards) {
      if (
        !isRecord(entry) ||
        typeof entry.shard !== "number" ||
        !Number.isInteger(entry.shard) ||
        entry.shard < 0 ||
        entry.shard >= shardCount ||
        !isFinitePair(entry.centroid) ||
        !isFinitePair(entry.drift) ||
        !isFiniteNumber(entry.nearness) ||
        !isFiniteNumber(entry.nearnessDrift) ||
        !list(entry.polygons)
      ) {
        return undefined;
      }
      for (const polygon of entry.polygons) {
        if (!isRecord(polygon) || !isHexColour(polygon.color) || !validPoints(polygon.points)) {
          return undefined;
        }
        colors.add(polygon.color);
      }
    }
  }
  return colors.size ? colors : undefined;
}

function readPalette(value: unknown, colors: ReadonlySet<string>): Map<string, string> | undefined {
  if (!isRecord(value) || Object.keys(value).length !== colors.size) {
    return undefined;
  }
  const palette = new Map<string, string>();
  for (const source of colors) {
    const target = value[source];
    if (!Object.hasOwn(value, source) || !isHexColour(target)) {
      return undefined;
    }
    palette.set(source, target);
  }
  return palette;
}

function recolor(core: ShardData, palette: ReadonlyMap<string, string>): ShardData {
  return {
    ...core,
    headings: core.headings.map((heading) => ({
      ...heading,
      shards: heading.shards.map((shard) => ({
        ...shard,
        polygons: shard.polygons.map((polygon) => {
          const target = palette.get(polygon.color)!;
          return target === polygon.color ? polygon : { ...polygon, color: target };
        }),
      })),
    })),
  };
}

/** Validates the candidate v2 wrapper as a whole. The caller keeps the separate v1 entry point. */
export function readShardPalettePack(
  value: unknown,
  archetype: string,
): ShardPalettePack | undefined {
  if (
    !isRecord(value) ||
    value.version !== 2 ||
    !isRecord(value.core) ||
    value.core.archetype !== archetype ||
    !isFiniteNumber(value.core.frame) ||
    !isFiniteNumber(value.core.halfSpan) ||
    !isRecord(value.palettes) ||
    Object.keys(value.palettes).length !== RECOLORS.length
  ) {
    return undefined;
  }
  const core = readShards(value.core);
  if (!core || !core.shards.length) {
    return undefined;
  }
  for (const shard of core.shards) {
    if (!validShard(shard)) {
      return undefined;
    }
  }
  const colors = readPolygonColors(core.headings, core.shards.length);
  if (!colors) {
    return undefined;
  }
  const palettes = new Map<Recolor, ReadonlyMap<string, string>>();
  for (const family of RECOLORS) {
    const palette = readPalette(value.palettes[family], colors);
    if (!Object.hasOwn(value.palettes, family) || !palette) {
      return undefined;
    }
    palettes.set(family, palette);
  }
  const views = new Map<Recolor, ShardData>();
  return {
    core,
    forFamily(family) {
      if (family === "coral") {
        return core;
      }
      const held = views.get(family);
      if (held) {
        return held;
      }
      const view = recolor(core, palettes.get(family)!);
      views.set(family, view);
      return view;
    },
  };
}
