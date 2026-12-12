import { hexColour, mixRgb } from "@andornaut/game-kit/runtime/colour";
import { clamp01 } from "@andornaut/game-kit/runtime/numbers";

import { type DefeatProfile, ENEMY_DEFEAT } from "../data/enemyDefeat.ts";
import type { Vec } from "../data/types.ts";
import { rotate } from "../lib/index.ts";
import type { DestructionData, ShardData, ShardFamily, ShardPolygon } from "./destructionArt.ts";
import type { EffectShape } from "./weaponEffects.ts";

export function defeatMotion(profile: DefeatProfile, timeMs: number) {
  const progress = clamp01(timeMs / profile.durationMs);
  const separation = clamp01(
    (timeMs - profile.separateMs) / (profile.durationMs - profile.separateMs),
  );
  return {
    alpha: clamp01((1 - progress) / 0.36),
    drift: 1 - (1 - separation) ** 2.4,
    progress,
  };
}

export function defeatBursts(
  profile: DefeatProfile,
  timeMs: number,
  point: Vec,
  width: number,
  angle: number,
): EffectShape[] {
  const scale = width / profile.referenceWidth;
  return profile.bursts.flatMap<EffectShape>(([start, x, y, radius, lifetime]) => {
    const u = (timeMs - start) / lifetime;
    if (u < 0 || u >= 1) {
      return [];
    }
    const offset = rotate(angle, { x: x * scale, y: y * scale });
    const at = { x: point.x + offset.x, y: point.y + offset.y };
    const alpha = (1 - u) ** 2;
    const size = radius * scale;
    const ring = size * (0.3 + 0.75 * u);
    return [
      { alpha: alpha * 0.55, at, colour: 0xff8640, kind: "disc", radius: size * (0.55 + u * 0.35) },
      ...(profile === ENEMY_DEFEAT.large && start === ENEMY_DEFEAT.large.bursts[3][0]
        ? []
        : [
            {
              alpha,
              at,
              colour: 0xffefd9,
              kind: "disc" as const,
              radius: size * (0.33 + u * 0.15),
            },
          ]),
      {
        alpha,
        at,
        colour: 0xffbf86,
        halfHeight: ring,
        halfWidth: ring,
        kind: "ellipse",
        stroke: Math.max(1, 2 * scale),
      },
    ];
  });
}

/** The authored pale cross is reserved for the large central burst. */
export function mainDefeatCore(profile: DefeatProfile, timeMs: number, width: number) {
  const [start, , , radius, lifetime] = ENEMY_DEFEAT.large.bursts[3];
  const age = (timeMs - start) / lifetime;
  if (profile !== ENEMY_DEFEAT.large || age < 0 || age >= 1) {
    return undefined;
  }
  const size = (2 * radius * width) / profile.referenceWidth;
  return { alpha: (1 - age) ** 2, width: size * (0.62 + age * 0.32) };
}

type PackedShard = ShardData["headings"][number]["shards"][number];

/** Cut a packed face in half while preserving its winding and material. */
function halfFace(points: readonly number[], axis: number, edge: number, side: number): number[] {
  const result: number[] = [];
  for (let i = 0; i < points.length; i += 2) {
    const j = (i + 2) % points.length;
    const a = (points[i + axis]! - edge) * side;
    const b = (points[j + axis]! - edge) * side;
    if (a >= 0) {
      result.push(points[i]!, points[i + 1]!);
    }
    if ((a < 0 && b > 0) || (a > 0 && b < 0)) {
      const t = a / (a - b);
      result.push(
        points[i]! + t * (points[j]! - points[i]!),
        points[i + 1]! + t * (points[j + 1]! - points[i + 1]!),
      );
    }
  }
  return result;
}

function splitShard(shard: PackedShard): PackedShard[] {
  const axis = Math.abs(shard.drift[0]) > Math.abs(shard.drift[1]) ? 1 : 0;
  const edge = shard.centroid[axis];
  return [-1, 1].map((side) => {
    const drift: [number, number] = [...shard.drift];
    drift[axis] += side * Math.hypot(...shard.drift) * 0.65;
    return {
      ...shard,
      drift,
      polygons: shard.polygons
        .map(({ color, points }) => ({ color, points: halfFace(points, axis, edge, side) }))
        .filter(({ points }) => points.length >= 6),
    };
  });
}

/** Keep packed faces in draw order while assigning the approved number of moving hull sections. */
export function defeatSections(shards: ShardData, heading: number, count: number, pivot: Vec) {
  const view = shards.headings[heading] ?? shards.headings[0];
  const entries = view?.shards ?? [];
  const hull = entries.filter((entry) => shards.shards[entry.shard]?.kind === "hull");
  if (hull.length > count) {
    const wedges = [...hull].sort((a, b) => a.shard - b.shard);
    const [first, second] = wedges;
    return entries.map((entry) =>
      entry === second
        ? { ...entry, centroid: first!.centroid, drift: first!.drift, shard: first!.shard }
        : entry,
    );
  }
  if (hull.length < count && hull.length > 0) {
    const distance = (entry: PackedShard) =>
      Math.hypot(entry.centroid[0] - pivot.x, entry.centroid[1] - pivot.y);
    const center = hull.reduce((best, entry) => (distance(entry) < distance(best) ? entry : best));
    return entries.flatMap((entry) => (entry === center ? splitShard(entry) : [entry]));
  }
  return entries;
}

export function defeatShardPolygons(
  data: DestructionData,
  family: ShardFamily,
  shards: ShardData,
  profile: DefeatProfile,
  view: { heading: number; pivot: Vec; scale: number; width: number },
  timeMs: number,
): ShardPolygon[] {
  const { alpha, drift, progress } = defeatMotion(profile, timeMs);
  const targetTravel = (profile.travel * view.width) / (profile.referenceWidth * view.scale);
  const cool = hexColour(data.shards.cool.families[family]);
  return defeatSections(shards, view.heading, profile.sections, view.pivot)
    .map((entry) => ({ entry, order: entry.nearness + entry.nearnessDrift * drift }))
    .sort((a, b) => a.order - b.order)
    .flatMap(({ entry }) => {
      const shard = shards.shards[entry.shard];
      const fleck = shard?.kind === "fleck";
      const reach = Math.hypot(...entry.drift);
      const travel = reach ? (targetTravel / reach) * drift * (fleck ? 1.5 : 1) : 0;
      const angle = (shard?.spin ?? 0) * drift;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const [cx, cy] = entry.centroid;
      return entry.polygons.map(({ color, points: source }) => {
        const points: number[] = [];
        for (let i = 0; i < source.length; i += 2) {
          const x = source[i]! - cx;
          const y = source[i + 1]! - cy;
          points.push(
            cx + x * cos - Math.sqrt(3) * y * sin + entry.drift[0] * travel,
            cy + (x * sin) / Math.sqrt(3) + y * cos + entry.drift[1] * travel,
          );
        }
        return {
          alpha: fleck ? clamp01(1 - progress / data.shards.fleckFadeEnd) : alpha,
          color: mixRgb(hexColour(color), cool, data.shards.cool.amount * progress),
          points,
        };
      });
    });
}

/** Choose radial cuts with roughly equal visible surface area across the composed hull. */
export function heavyDefeatSections(pixels: ImageData, center: Vec, count: number) {
  const { data, height, width } = pixels;
  const turn = 2 * Math.PI;
  const start = -Math.PI * 0.93;
  const bins = new Uint32Array(720);
  let total = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const alpha = data[(y * width + x) * 4 + 3]!;
      if (alpha === 0) {
        continue;
      }
      const angle = Math.atan2(y + 0.5 - center.y, x + 0.5 - center.x);
      const fraction = ((angle - start + turn) % turn) / turn;
      const index = Math.floor(fraction * bins.length);
      bins[index] = bins[index]! + alpha;
      total += alpha;
    }
  }
  if (total === 0) {
    return [];
  }
  const cuts = [start];
  let accumulated = 0;
  for (const [index, value] of bins.entries()) {
    accumulated += value;
    while (cuts.length < count && accumulated * count >= total * cuts.length) {
      const fraction = ((total * cuts.length) / count - (accumulated - value)) / value;
      cuts.push(start + ((index + fraction) / bins.length) * turn);
    }
  }
  cuts.push(start + turn);
  return cuts.slice(0, -1).map((from, index) => ({ from, to: cuts[index + 1]! }));
}
