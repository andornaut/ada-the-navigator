import { readFileSync } from "node:fs";

import { hexColour, mixRgb } from "@andornaut/game-kit/runtime/colour";
import { describe, expect, it } from "vitest";

import {
  defeatBursts,
  defeatMotion,
  defeatSections,
  heavyDefeatSections,
  mainDefeatCore,
} from "../art/enemyDefeatArt.ts";
import {
  flashAt,
  readDestruction,
  readShardPalettePack,
  readShards,
  reducedAt,
  shardAlpha,
  shardFamily,
  shardPolygons,
  wreckFlashAt,
} from "../art/index.ts";
import { ENEMY_DEFEAT } from "../data/enemyDefeat.ts";
import { CORE_MANIFEST, publicJson } from "../testing/publicArt.ts";

const read = (path: string): unknown =>
  JSON.parse(readFileSync(new URL(`../../public/art/enemies/${path}`, import.meta.url), "utf8"));
const data = readDestruction(read("destruction.json"))!;
// Each archetype's shard pack, at the path the core manifest's sidecars name.
const sidecars = CORE_MANIFEST.sidecars as Record<string, { shards: string }>;
const shardSource = (archetype: string) => {
  const value = publicJson(sidecars[archetype]!.shards) as {
    core: { archetype: string; halfSpan: number };
  };
  expect(readShardPalettePack(value, archetype)?.core).toBe(value.core);
  return value.core;
};
const fighterSource = shardSource("fighter");
const fighter = readShards(fighterSource)!;
// The producer sizes the flash from the raw model half-span, rounded to three decimals.
const fighterFlashWidth = Math.round(fighterSource.halfSpan * 1.98 * 1000) / 1000;
const timing = data.archetypes.fighter!;

describe("enemy destruction art", () => {
  it("reads the timings and every shard archetype", () => {
    expect(fighterSource).toMatchObject({ archetype: "fighter", frame: 80, halfSpan: 21.44 });
    expect(timing).toMatchObject({
      durationMs: 430,
      flashWidth: fighterFlashWidth,
      releaseMs: 140,
    });
    expect(Object.keys(data.archetypes).sort()).toEqual([
      "fighter",
      "interceptor",
      "retaliator",
      "retaliatorCargoHauler",
      "retaliatorMiningFreighter",
      "swarm",
    ]);
    for (const [archetype, timing] of Object.entries(data.archetypes)) {
      const source = shardSource(archetype);
      expect(source.archetype).toBe(archetype);
      expect(readShards(source), archetype).toBeDefined();
      expect(timing.flashWidth, archetype).toBe(Math.round(source.halfSpan * 1.98 * 1000) / 1000);
    }
    expect(readShards({ version: 2 })).toBeUndefined();
  });

  it("draws the idle frame's shards unmoved at the start", () => {
    const polygons = shardPolygons(data, "coral", fighter, timing.durationMs, 0, 0);
    const source = fighter.headings[0]!.shards.flatMap((shard) => shard.polygons);
    expect(polygons).toHaveLength(source.length);
    for (const polygon of polygons) {
      expect(polygon.alpha).toBe(1);
      const match = source.find(
        (entry) =>
          entry.points.length === polygon.points.length &&
          entry.points.every((value, index) => Math.abs(value - polygon.points[index]!) < 1e-9),
      );
      expect(match).toBeDefined();
      expect(polygon.color).toBe(hexColour(match!.color));
    }
  });

  it("drifts, shrinks to 65%, cools 55% toward the family's tone and is gone by the end", () => {
    const shard = fighter.headings[3]!.shards[0]!;
    const end = shardPolygons(data, "coral", fighter, timing.durationMs, 3, timing.durationMs);
    const [x, y] = [shard.polygons[0]!.points[0]!, shard.polygons[0]!.points[1]!];
    const [cx, cy] = shard.centroid;
    const spin = fighter.shards[shard.shard]!.spin;
    const dx = (x - cx) * 0.65;
    const dy = (y - cy) * 0.65;
    const expected = [
      cx + Math.cos(spin) * dx - Math.sqrt(3) * Math.sin(spin) * dy + shard.drift[0],
      cy + (Math.sin(spin) / Math.sqrt(3)) * dx + Math.cos(spin) * dy + shard.drift[1],
    ];
    const moved = end.find(
      (polygon) =>
        Math.abs(polygon.points[0]! - expected[0]!) < 1e-6 &&
        Math.abs(polygon.points[1]! - expected[1]!) < 1e-6,
    );
    expect(moved).toBeDefined();
    expect(moved!.color).toBe(
      mixRgb(hexColour(shard.polygons[0]!.color), hexColour("#7f4b3d"), 0.55),
    );
    expect(end.every((polygon) => polygon.alpha === 0)).toBe(true);
  });

  it("cools each family toward its own darkest hull tone", () => {
    expect(data.shards.cool).toEqual({
      amount: 0.55,
      families: { claim: "#703921", coral: "#7f4b3d", garnet: "#823643", needle: "#75313a" },
    });
    const half = (family: "claim" | "needle") =>
      shardPolygons(data, family, fighter, 1000, 0, 500).map(({ color }) => color);
    // The same moment without cooling, so the draw order matches.
    const uncooled = {
      ...data,
      shards: { ...data.shards, cool: { ...data.shards.cool, amount: 0 } },
    };
    const source = shardPolygons(uncooled, "coral", fighter, 1000, 0, 500);
    expect(half("claim")).toEqual(
      source.map(({ color }) => mixRgb(color, hexColour("#703921"), 0.55 * 0.5)),
    );
    expect(half("needle")).toEqual(
      source.map(({ color }) => mixRgb(color, hexColour("#75313a"), 0.55 * 0.5)),
    );
    expect(shardFamily("garnet")).toBe("garnet");
    expect(shardFamily(undefined)).toBe("coral");
    expect(shardFamily("unknown")).toBe("coral");
  });

  it("holds hull shards at 1, 0.6 and 0.3 and fades flecks out by 60%", () => {
    expect([0, 0.549, 0.55, 0.799, 0.8, 0.999, 1].map((u) => shardAlpha(data, u))).toEqual([
      1, 1, 0.6, 0.6, 0.3, 0.3, 0,
    ]);
    const at = (u: number) => shardPolygons(data, "coral", fighter, 1000, 0, u * 1000);
    const kinds = fighter.headings[0]!.shards.map((shard) => fighter.shards[shard.shard]!.kind);
    expect(kinds).toContain("fleck");
    expect(new Set(at(0.7).map(({ alpha }) => alpha))).toEqual(new Set([0.6, 0]));
    expect(at(0.6).filter((polygon) => polygon.alpha === 0).length).toBeGreaterThan(0);
    const { fade, ...rest } = data.shards;
    expect(readDestruction({ ...data, shards: { ...rest, fade: { steps: [] } } })).toBeUndefined();
    expect(
      readDestruction({ ...data, shards: { ...rest, fade: { exponent: 1.3, from: 0.3 } } }),
    ).toBeUndefined();
    expect(fade.steps).toHaveLength(3);
  });

  it("flashes for 80 ms at full then reduced width", () => {
    expect(flashAt(data, timing, 0)).toEqual({ alpha: 0.922, width: fighterFlashWidth });
    expect(flashAt(data, timing, 40)).toEqual({ alpha: 0.588, width: fighterFlashWidth * 0.55 });
    expect(flashAt(data, timing, 80)).toBeNull();
  });

  it("uses the same destruction flash after missile and other weapon hits", () => {
    expect(wreckFlashAt(data, timing, { age: 0 })).toEqual(flashAt(data, timing, 0));
    expect(wreckFlashAt(data, timing, { age: 0.04 })).toEqual(flashAt(data, timing, 40));
    expect(wreckFlashAt(data, timing, { age: 0, blasted: true })).toEqual(flashAt(data, timing, 0));
    expect(wreckFlashAt(data, timing, { age: 0.04, blasted: true })).toEqual(
      flashAt(data, timing, 40),
    );
    expect(wreckFlashAt(data, timing, { age: 0.08, blasted: true })).toBeNull();
  });

  it("tints, shrinks and fades the idle frame under reduced motion", () => {
    expect(reducedAt(data, timing, 0)).toEqual({ alpha: 1, scale: 1, tint: 0xffffff });
    const half = reducedAt(data, timing, timing.reduced.durationMs / 2)!;
    expect(half.alpha).toBeCloseTo(0.5, 9);
    expect(half.scale).toBeCloseTo(0.9, 9);
    expect(half.tint).toBe(mixRgb(0xffffff, 0xc1b9b8, 0.5));
    expect(reducedAt(data, timing, timing.reduced.durationMs)).toBeNull();
  });
});

describe("staged defeat presentation", () => {
  it("uses the authored burst offsets, radii, lifetimes and start beats", () => {
    const { large, medium, small } = ENEMY_DEFEAT;
    const point = { x: 100, y: 100 };
    expect(defeatBursts(small, 0, point, 35, 0)).toContainEqual({
      alpha: 1,
      at: point,
      colour: 0xffbf86,
      halfHeight: 6.3,
      halfWidth: 6.3,
      kind: "ellipse",
      stroke: 2,
    });
    expect(defeatBursts(small, 130, point, 35, 0)).toEqual([]);
    expect(defeatBursts(medium, 109, point, 70, 0)).toHaveLength(3);
    expect(defeatBursts(medium, 110, point, 70, Math.PI / 2).at(-1)).toMatchObject({
      alpha: 1,
      at: { x: 100, y: 110 },
      halfWidth: 11.4,
    });
    expect(defeatBursts(large, 125, point, 231, 0).at(-1)).toMatchObject({
      alpha: 1,
      at: { x: 154, y: 90 },
      halfWidth: 12.6,
    });
    expect(defeatBursts(large, 265, point, 231, 0).at(-1)).toMatchObject({
      alpha: 1,
      at: { x: 110, y: 109 },
      halfWidth: expect.closeTo(15.9),
    });
    expect(defeatBursts(large, 410, point, 231, 0).at(-1)).toMatchObject({
      alpha: 1,
      at: point,
      halfWidth: 31.5,
    });
    expect(defeatBursts(large, 880, point, 231, 0)).toEqual([]);
  });

  it("separates and fades on the profile clock", () => {
    for (const profile of Object.values(ENEMY_DEFEAT)) {
      expect(defeatMotion(profile, profile.separateMs).drift).toBe(0);
      expect(defeatMotion(profile, profile.separateMs + 1).drift).toBeGreaterThan(0);
      expect(defeatMotion(profile, profile.durationMs * 0.63).alpha).toBe(1);
      expect(defeatMotion(profile, profile.releaseMs).alpha).toBeGreaterThan(0);
      expect(defeatMotion(profile, profile.durationMs)).toEqual({
        alpha: 0,
        drift: 1,
        progress: 1,
      });
    }
  });

  it.each([
    ["fleetSwarm", 4],
    ["fleetFighter", 4],
    ["fleetInterceptor", 4],
    ["fleetRetaliator", 7],
    ["fleetRetaliatorCargoHauler", 7],
    ["fleetRetaliatorMiningFreighter", 7],
  ] as const)(
    "uses %s's packed faces for %d moving hull sections in every heading",
    (key, count) => {
      const core = (read(`${key}-shards-packed.json`) as { core: { frame: number } }).core;
      const shards = readShards(core)!;
      const pivot = { x: core.frame / 2, y: core.frame / 2 };
      shards.headings.forEach((_, heading) => {
        const sections = defeatSections(shards, heading, count, pivot).filter(
          (entry) => shards.shards[entry.shard]?.kind === "hull" && entry.polygons.length,
        );
        expect(
          new Set(
            sections.map(({ centroid, drift, shard }) => JSON.stringify([centroid, drift, shard])),
          ).size,
        ).toBe(count);
      });
    },
  );

  it("uses the authored core only for the large main burst", () => {
    const { large, medium } = ENEMY_DEFEAT;
    expect(mainDefeatCore(large, 409, 231)).toBeUndefined();
    expect(mainDefeatCore(medium, 410, 70)).toBeUndefined();
    expect(mainDefeatCore(large, 410, 231)).toEqual({
      alpha: 1,
      width: expect.closeTo(130.2),
    });
    expect(mainDefeatCore(large, 645, 231)?.alpha).toBeCloseTo(0.25);
    expect(mainDefeatCore(large, 880, 231)).toBeUndefined();
  });

  it("partitions visible hull coverage into eleven contiguous radial wedges", () => {
    const width = 96;
    const height = 72;
    const center = { x: 48, y: 36 };
    const pixels = new Uint8ClampedArray(width * height * 4);
    const angles: number[] = [];
    for (let y = 14; y < height - 14; y++) {
      for (let x = 8; x < width - 8; x++) {
        pixels[(y * width + x) * 4 + 3] = 255;
        angles.push(Math.atan2(y + 0.5 - center.y, x + 0.5 - center.x));
      }
    }
    const sections = heavyDefeatSections(
      { colorSpace: "srgb", data: pixels, height, width },
      center,
      11,
    );
    expect(sections).toHaveLength(11);
    const first = sections[0]!.from;
    const turn = Math.PI * 2;
    expect(sections.at(-1)!.to - first).toBeCloseTo(turn);
    const projected = angles.map((angle) => first + ((angle - first + turn) % turn));
    sections.forEach(({ from, to }, index) => {
      expect(to - from).toBeGreaterThan(0);
      if (index > 0) {
        expect(from).toBe(sections[index - 1]!.to);
      }
      const area = projected.filter((angle) => angle >= from && angle < to).length;
      expect(area).toBeGreaterThan(angles.length / 13);
      expect(area).toBeLessThan(angles.length / 9);
    });
  });
});
